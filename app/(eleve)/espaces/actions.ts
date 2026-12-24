"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { StatutSujet } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { prisma } from "@/lib/db";
import { lienEspace } from "@/lib/evenements";
import { type ThemePropose, tagDuParticipant } from "@/lib/espace-offre";
import { utilisateurCourant } from "@/lib/session";
import { FINE, typographie } from "@/lib/typographie";
import {
  retirerThemeSchema,
  type SujetEntree,
  sujetSchema,
  type ThemeEntree,
  THEMES_PAR_LIVE,
  themeSchema,
} from "@/lib/validations/espace-offre";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const SESSION_EXPIREE = "Votre session a expiré. Reconnectez-vous.";

// L'espace du tag et l'accueil (carte de l'espace : sujet attendu, prochaine action) suivent le changement.
function revalider(cles: string[]) {
  for (const cle of new Set(cles)) revalidatePath(lienEspace(cle));
  revalidatePath("/");
}

// ——— Sujet de projet

export type SujetEnregistre = { texte: string; statut: StatutSujet; modifieLe: Date };

// Dépose ou modifie le sujet de projet de l'élève pour un tag qui en demande un (Tag.sujetProjet), tant que la date
// limite n'est pas passée et que le sujet n'est pas validé. Un sujet à revoir repasse en attente quand l'élève le
// modifie ; le retour de l'équipe reste lisible. L'écriture ne touche jamais un sujet validé entre-temps.
export async function enregistrerSujet(entree: SujetEntree): Promise<Resultat<SujetEnregistre>> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: SESSION_EXPIREE };
  const v = sujetSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Ce sujet n’est pas valide." };
  const { cle, texte } = v.data;
  try {
    const tag = await tagDuParticipant(utilisateur.id, cle);
    if (!tag?.sujetProjet) return { ok: false, erreur: "Aucun sujet de projet n’est attendu ici. Rechargez la page." };
    if (tag.sujetAvant && tag.sujetAvant <= new Date()) {
      return { ok: false, erreur: `La date limite est passée${FINE}: le sujet ne se dépose ni ne se modifie plus.` };
    }
    const cleSujet = { tagId_userId: { tagId: tag.id, userId: utilisateur.id } };
    const selection = { texte: true, statut: true, updatedAt: true } as const;
    const existant = await prisma.sujetProjet.findUnique({ where: cleSujet, select: selection });
    if (existant?.statut === "VALIDE") return { ok: false, erreur: `Votre sujet est validé${FINE}: il ne se modifie plus.` };
    if (existant && existant.texte === texte) {
      return existant.statut === "A_REVOIR"
        ? { ok: false, erreur: "Modifiez votre sujet avant de l’envoyer de nouveau." }
        : { ok: true, donnees: { texte: existant.texte, statut: existant.statut, modifieLe: existant.updatedAt } };
    }

    let enregistre: { texte: string; statut: StatutSujet; updatedAt: Date } | null = null;
    if (!existant) {
      try {
        enregistre = await prisma.sujetProjet.create({ data: { tagId: tag.id, userId: utilisateur.id, texte }, select: selection });
      } catch (erreur) {
        // Deux envois simultanés (double clic, deux onglets) : le second modifie le sujet créé par le premier.
        if (!(erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")) throw erreur;
      }
    }
    if (!enregistre) {
      // Jamais sur un sujet validé entre la lecture et l'écriture
      const { count } = await prisma.sujetProjet.updateMany({
        where: { tagId: tag.id, userId: utilisateur.id, statut: { not: "VALIDE" } },
        data: { texte, statut: "EN_ATTENTE" },
      });
      if (!count) return { ok: false, erreur: `Votre sujet vient d’être validé${FINE}: il ne se modifie plus. Rechargez la page.` };
      enregistre = await prisma.sujetProjet.findUniqueOrThrow({ where: cleSujet, select: selection });
    }
    revalider([tag.cle]);
    return { ok: true, donnees: { texte: enregistre.texte, statut: enregistre.statut, modifieLe: enregistre.updatedAt } };
  } catch (erreur) {
    console.error(`[espace] sujet non enregistré (groupe d'accès ${cle}, élève ${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Votre sujet n’a pas été enregistré. Réessayez dans un instant." };
  }
}

// ——— Thèmes proposés pour les lives

// Tags du live qui recueillent des thèmes et auxquels l'élève est inscrit (accès actif) : s'il n'y en a aucun, le live
// n'accepte pas sa proposition.
function tagsAThemes(userId: string) {
  return { where: { themesLives: true, acces: { some: { userId, ...accesActif() } } }, select: { cle: true } } as const;
}

// Propose un thème pour un live à venir d'un tag qui en recueille (Tag.themesLives), tant que le live n'a pas commencé ;
// THEMES_PAR_LIVE au plus par live et par élève, sans doublon.
export async function proposerTheme(entree: ThemeEntree): Promise<Resultat<ThemePropose>> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: SESSION_EXPIREE };
  const v = themeSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Ce thème n’est pas valide." };
  const { evenementId, texte } = v.data;
  try {
    const evenement = await prisma.evenement.findUnique({
      where: { id: evenementId },
      select: { debut: true, tags: tagsAThemes(utilisateur.id), themes: { where: { userId: utilisateur.id }, select: { texte: true } } },
    });
    if (!evenement?.tags.length) return { ok: false, erreur: "Ce live ne recueille pas de thèmes. Rechargez la page." };
    if (evenement.debut <= new Date()) return { ok: false, erreur: `Ce live a commencé${FINE}: les propositions sont closes.` };
    if (evenement.themes.length >= THEMES_PAR_LIVE) {
      return { ok: false, erreur: `Vous avez déjà proposé ${THEMES_PAR_LIVE} thèmes pour ce live, merci${FINE}! Gardez les suivants pour le prochain.` };
    }
    const egal = (a: string) => a.trim().toLocaleLowerCase("fr") === texte.toLocaleLowerCase("fr");
    if (evenement.themes.some((t) => egal(t.texte))) return { ok: false, erreur: "Vous avez déjà proposé ce thème." };
    const theme = await prisma.themeLive.create({
      data: { evenementId, userId: utilisateur.id, texte },
      select: { id: true, texte: true, createdAt: true },
    });
    revalider(evenement.tags.map((t) => t.cle));
    return { ok: true, donnees: { id: theme.id, texte: typographie(theme.texte), creeLe: theme.createdAt, traite: false } };
  } catch (erreur) {
    console.error(`[espace] thème non enregistré (live ${evenementId}, élève ${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Votre thème n’a pas été enregistré. Réessayez dans un instant." };
  }
}

// Retire un thème proposé par l'élève, tant que l'équipe ne l'a pas traité. Un thème déjà parti (autre onglet) : rien à
// faire, la réponse le dit comme un retrait réussi.
export async function retirerTheme(entree: { id: string }): Promise<Resultat> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: SESSION_EXPIREE };
  const v = retirerThemeSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Proposition introuvable. Rechargez la page." };
  try {
    const theme = await prisma.themeLive.findFirst({
      where: { id: v.data.id, userId: utilisateur.id },
      select: { traiteLe: true, evenement: { select: { tags: tagsAThemes(utilisateur.id) } } },
    });
    if (!theme) return { ok: true, donnees: null };
    if (theme.traiteLe) return { ok: false, erreur: `L’équipe a déjà traité ce thème${FINE}: il reste dans la liste.` };
    if (!theme.evenement.tags.length) return { ok: false, erreur: "Votre inscription à ce live n’est plus active. Rechargez la page." };
    const { count } = await prisma.themeLive.deleteMany({ where: { id: v.data.id, userId: utilisateur.id, traiteLe: null } });
    // Rien d'effacé : l'équipe l'a traité entre-temps, ou il est déjà parti (autre onglet)
    if (!count && (await prisma.themeLive.count({ where: { id: v.data.id, traiteLe: { not: null } } }))) {
      return { ok: false, erreur: `L’équipe vient de traiter ce thème${FINE}: il reste dans la liste.` };
    }
    revalider(theme.evenement.tags.map((t) => t.cle));
    return { ok: true, donnees: null };
  } catch (erreur) {
    console.error(`[espace] thème non retiré (${v.data.id}, élève ${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Le thème n’a pas été retiré. Réessayez dans un instant." };
  }
}
