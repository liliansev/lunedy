"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { envoiConfigure, envoyerEssaiExpediteur, ErreurEnvoi } from "@/lib/email";
import { FONCTIONS, lireFonctionsJson } from "@/lib/fonctions-base";
import { domaineEnvoi } from "@/lib/liens";
import { organismeCourant } from "@/lib/organisme/contexte";
import { horsOffre } from "@/lib/organisme/offre-hebergee";
import { etiquetteReglages, lireReglagesEnBase } from "@/lib/reglages";
import { utilisateurCourant } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import {
  aideSchema,
  contactSchema,
  deplacerLienSchema,
  type FonctionEntree,
  fonctionSchema,
  idSchema,
  lienSchema,
  modifierLienSchema,
  type AideEntree,
  type ContactEntree,
  type LienEntree,
  type LienSortie,
} from "@/lib/validations/reglages";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const LIEN_DISPARU = { ok: false as const, erreur: "Ce lien n’existe plus. Rechargez la page." };
const TAG_DISPARU = { ok: false as const, erreur: "Un groupe d’accès choisi n’existe plus. Rechargez la page." };
const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);
// Écriture refusée par la base, cause inconnue : l'erreur est journalisée avec son contexte, l'interface dit quoi refaire.
const echec = (quoi: string) => ({ ok: false as const, erreur: `${quoi} Réessayez dans un instant.` });

async function adminCourant() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

// Tout le site relit les réglages à la requête suivante (adresse de contact du pied de connexion, du menu du compte,
// des e-mails ; page d'aide ; barre latérale).
function publier() {
  updateTag(etiquetteReglages());
}

// Groupes d'accès du public : « tous » vide la liste ; un groupe supprimé entre-temps est refusé.
async function tagsDuPublic(lien: LienSortie) {
  const cles = lien.public === "tous" ? [] : [...new Set(lien.tags)];
  if (cles.length && (await prisma.tag.count({ where: { cle: { in: cles } } })) !== cles.length) return null;
  return cles;
}

// ——— Liens de la barre latérale

export async function creerLien(entree: LienEntree): Promise<Resultat<{ id: string }>> {
  const v = lienSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  let cree: { id: string };
  try {
    const cles = await tagsDuPublic(v.data);
    if (!cles) return TAG_DISPARU;
    // En dernier : après le plus grand rang.
    const dernier = await prisma.lienNavigation.aggregate({ _max: { position: true } });
    cree = await prisma.lienNavigation.create({
      data: {
        libelle: v.data.libelle,
        url: v.data.url,
        position: (dernier._max.position ?? -1) + 1,
        tags: { connect: cles.map((cle) => ({ cle })) },
      },
      select: { id: true },
    });
  } catch (erreur) {
    // P2025 : un tag choisi supprimé entre la vérification et l'écriture.
    if (codePrisma(erreur) === "P2025") return TAG_DISPARU;
    console.error(`[reglages] lien non créé (« ${v.data.libelle} », ${v.data.url})`, erreur);
    return echec("Le lien n’a pas été créé.");
  }
  publier();
  return { ok: true, donnees: cree };
}

export async function modifierLien(entree: { id: string; lien: LienEntree }): Promise<Resultat> {
  const v = modifierLienSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  const { id, lien } = v.data;
  try {
    const cles = await tagsDuPublic(lien);
    if (!cles) return TAG_DISPARU;
    await prisma.lienNavigation.update({
      where: { id },
      data: { libelle: lien.libelle, url: lien.url, tags: { set: cles.map((cle) => ({ cle })) } },
    });
  } catch (erreur) {
    // P2025 : le lien a été supprimé entre-temps (autre onglet), ou un tag choisi.
    if (codePrisma(erreur) === "P2025") {
      const existe = await prisma.lienNavigation.count({ where: { id } }).catch(() => 0);
      return existe ? TAG_DISPARU : LIEN_DISPARU;
    }
    console.error(`[reglages] lien ${id} non modifié`, erreur);
    return echec("Le lien n’a pas été modifié.");
  }
  publier();
  return { ok: true, donnees: null };
}

export async function supprimerLien(entree: { id: string }): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  try {
    const { count } = await prisma.lienNavigation.deleteMany({ where: { id: v.data.id } });
    if (!count) return LIEN_DISPARU;
  } catch (erreur) {
    console.error(`[reglages] lien ${v.data.id} non supprimé`, erreur);
    return echec("Le lien n’a pas été supprimé.");
  }
  publier();
  return { ok: true, donnees: null };
}

// Monter ou descendre d'un cran : l'ordre entier est réécrit (0, 1, 2…), ce qui répare au passage deux rangs égaux.
export async function deplacerLien(entree: { id: string; sens: "haut" | "bas" }): Promise<Resultat> {
  const v = deplacerLienSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  try {
    const ordre = (await prisma.lienNavigation.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } })).map((l) => l.id);
    const i = ordre.indexOf(v.data.id);
    if (i < 0) return LIEN_DISPARU;
    const j = v.data.sens === "haut" ? i - 1 : i + 1;
    if (j < 0 || j >= ordre.length) return { ok: true, donnees: null };
    [ordre[i], ordre[j]] = [ordre[j]!, ordre[i]!];
    await prisma.$transaction(ordre.map((id, position) => prisma.lienNavigation.update({ where: { id }, data: { position } })));
  } catch (erreur) {
    // P2025 : un lien de la liste supprimé pendant le déplacement (autre onglet).
    if (codePrisma(erreur) === "P2025") return LIEN_DISPARU;
    console.error(`[reglages] lien ${v.data.id} non déplacé (${v.data.sens})`, erreur);
    return echec("Le lien n’a pas été déplacé.");
  }
  publier();
  return { ok: true, donnees: null };
}

// Ordre complet, posé par la liste réordonnable (glisser ou clavier) : il doit nommer chaque lien une fois, sinon un
// autre onglet a ajouté ou supprimé un lien entre-temps.
const ordreLiensSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(200) });

export async function ordonnerLiens(entree: { ids: string[] }): Promise<Resultat> {
  const v = ordreLiensSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  try {
    const existants = new Set((await prisma.lienNavigation.findMany({ select: { id: true } })).map((l) => l.id));
    const ids = v.data.ids;
    if (new Set(ids).size !== ids.length || ids.length !== existants.size || ids.some((id) => !existants.has(id))) {
      return { ok: false, erreur: "La liste des liens a changé entre-temps. Rechargez la page." };
    }
    await prisma.$transaction(ids.map((id, position) => prisma.lienNavigation.update({ where: { id }, data: { position } })));
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") return LIEN_DISPARU;
    console.error("[reglages] ordre des liens non enregistré", erreur);
    return echec("L’ordre des liens n’a pas été enregistré.");
  }
  publier();
  return { ok: true, donnees: null };
}

// ——— Contact et expéditeur

export async function enregistrerContact(entree: ContactEntree): Promise<Resultat> {
  const v = contactSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const admin = await adminCourant();
  if (!admin) return REFUS;
  const { contact, expediteurNom, expediteurEmail } = v.data;
  // Resend refuse d'envoyer depuis un domaine qu'il n'a pas validé : tous les e-mails (liens de connexion compris)
  // échoueraient.
  const domaine = domaineEnvoi();
  if (domaine && expediteurEmail && !expediteurEmail.endsWith(`@${domaine}`)) {
    return { ok: false, erreur: `L’adresse d’expédition doit finir par @${domaine}, le domaine validé chez Resend.` };
  }
  const donnees = { contact, expediteurNom: expediteurNom || null, expediteurEmail: expediteurEmail || null };

  // Nouvel expéditeur : un e-mail d'essai part d'abord, avec lui, à l'administrateur connecté. Resend le refuse (domaine
  // non validé, nom mal formé) : rien n'est enregistré, et les e-mails continuent de partir comme avant.
  if (donnees.expediteurEmail && envoiConfigure()) {
    let actuel: { nom: string | null; email: string } | null;
    try {
      actuel = (await lireReglagesEnBase()).expediteur;
    } catch (erreur) {
      console.error("[reglages] réglages actuels illisibles avant l'essai de l'expéditeur", erreur);
      return echec("Les réglages actuels n’ont pas pu être lus.");
    }
    const expediteur = { nom: donnees.expediteurNom, email: donnees.expediteurEmail };
    if (actuel?.email !== expediteur.email || actuel.nom !== expediteur.nom) {
      try {
        await envoyerEssaiExpediteur({ a: admin.email, expediteur, contact });
      } catch (erreur) {
        console.error(`[reglages] e-mail d'essai de l'expéditeur ${expediteur.email} refusé, réglages non enregistrés`, erreur);
        const detail = erreur instanceof ErreurEnvoi ? erreur.detail : "erreur inconnue";
        return {
          ok: false,
          erreur: `L’e-mail d’essai à ${admin.email} n’est pas parti, rien n’est enregistré. Réponse de Resend${FINE}: ${detail}`,
        };
      }
    }
  }

  try {
    await prisma.reglages.upsert({ where: { id: "unique" }, create: { id: "unique", ...donnees }, update: donnees });
  } catch (erreur) {
    console.error(`[reglages] contact et expéditeur non enregistrés (${contact}, ${donnees.expediteurEmail ?? "EMAIL_FROM"})`, erreur);
    return echec("Le contact et l’expéditeur n’ont pas été enregistrés.");
  }
  publier();
  return { ok: true, donnees: null };
}

// ——— Page d'aide

export async function enregistrerAide(entree: AideEntree): Promise<Resultat> {
  const v = aideSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await adminCourant())) return REFUS;
  // Vide : l'élève lit le texte par défaut.
  const aideMd = v.data.aideMd.trim() ? v.data.aideMd : null;
  try {
    await prisma.reglages.upsert({ where: { id: "unique" }, create: { id: "unique", aideMd }, update: { aideMd } });
  } catch (erreur) {
    console.error(`[reglages] page d'aide non enregistrée (${aideMd?.length ?? 0} caractères)`, erreur);
    return echec("La page d’aide n’a pas été enregistrée.");
  }
  publier();
  return { ok: true, donnees: null };
}

// ——— Fonctions (/admin/reglages/fonctions)

// Allume ou coupe une fonction : rien n'est effacé, la fonction est seulement cachée (lib/fonctions-base.ts). Deux
// bascules simultanées (deux onglets) passent l'une après l'autre : chacune relit la valeur de l'autre avant d'écrire.
export async function modifierFonction(entree: FonctionEntree): Promise<Resultat> {
  const v = fonctionSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const admin = await adminCourant();
  if (!admin) return REFUS;
  const { cle, active } = v.data;
  const libelle = FONCTIONS.find((f) => f.cle === cle)?.libelle ?? cle;
  if (horsOffre(organismeCourant()).includes(cle)) return { ok: false, erreur: `La fonction ${libelle} n’est pas comprise dans votre offre.` };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('reglages:fonctions'))`;
      const actuel = await tx.reglages.findUnique({ where: { id: "unique" }, select: { fonctions: true } });
      const fonctions = { ...lireFonctionsJson(actuel?.fonctions), [cle]: active };
      await tx.reglages.upsert({ where: { id: "unique" }, create: { id: "unique", fonctions }, update: { fonctions } });
    });
  } catch (erreur) {
    console.error(`[reglages] fonction ${cle} non ${active ? "allumée" : "coupée"}`, erreur);
    return echec(`La fonction ${libelle} n’a pas été ${active ? "allumée" : "coupée"}.`);
  }
  console.info(`[reglages] fonction ${cle} ${active ? "allumée" : "coupée"} par ${admin.email}`);
  publier();
  return { ok: true, donnees: null };
}
