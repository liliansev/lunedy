"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { accesActif, accorderAcces, appliquerEvenementsAcces, envoyerLienBienvenue } from "@/lib/acces";
import { traiterAccesTermines } from "@/lib/automatisations";
import { DOMAINE_APERCU } from "@/lib/apercu";
import { REFUS_SUPPRESSION_ADMIN, supprimerCompte } from "@/lib/compte";
import { prisma } from "@/lib/db";
import { ACTIVITE_INVITATION, JOURS_ENTRE_RELANCES, planRelances } from "@/lib/eleves";
import { ErreurEtiquette, poserEtiquettes } from "@/lib/etiquettes";
import { type BilanAutomatisations, bilanVide, cumulerBilans } from "@/lib/validations/automatisations";
import { evenementsAccesDonne } from "@/lib/evenements-automatisations";
import { adresseSansEnvoi } from "@/lib/email";
import { CLE_TAG_LAB } from "@/lib/lab";
import { supprimerObjet } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { accesIdSchema, donnerAccesSchema, eleveIdSchema, finDuJour, separerEmails, type DonnerAccesInput } from "@/lib/validations/acces";
import {
  type ModifierEleveInput,
  modifierEleveSchema,
  rechercheElevesSchema,
  renommerEleveSchema,
  type RenommerEleveInput,
  type SupprimerEleveInput,
  supprimerEleveSchema,
} from "@/lib/validations/eleves";

type Resultat<T = undefined> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };

async function estAdmin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

export type BilanDon = {
  eleves: number;
  crees: number;
  prolonges: number;
  retablis: number;
  // Accès manuels au Lab passés en abonnement payant (origine ACHAT), sans autre changement
  abonnements: number;
  deja: number;
  emailsEnvoyes: number;
  // Adresses à reprendre, avec la raison. `genre` : « acces » (rien n'a été ouvert : à renvoyer tel quel) ou
  // « invitation » (l'accès est ouvert, seul l'e-mail n'est pas parti : un second envoi répondrait « déjà », R-ADM-1).
  // Pour une invitation, `eleveId` et `connecte` disent où la renvoyer (REGRESSION-admin-3) : « Renvoyer l'invitation »
  // du menu de la ligne pour un élève jamais connecté, « Renvoyer le lien de connexion » de l'accès sur sa fiche sinon.
  echecs: (
    { email: string; raison: string; genre: "acces" } | { email: string; raison: string; genre: "invitation"; eleveId: string | null; connecte: boolean }
  )[];
  // Élèves touchés (créés ou existants) : la liste les éclaire en voile jaune
  ids: string[];
  // Adresses de comptes administrateurs : ils reçoivent l'accès mais n'apparaissent pas dans la liste des élèves
  administrateurs: string[];
  // Tags posés (une pose par élève et par tag nouveau), bilan de leurs automatisations (sans e-mail : l'invitation suffit),
  // et l'erreur s'ils n'ont pas été posés
  tagsPoses: number;
  automatisations: BilanAutomatisations;
  erreurTags: string | null;
};

// Ouvre les accès choisis pour chaque adresse (voir accorderAcces pour les cas « déjà », « prolongé », « rétabli »).
// Chaque adresse est traitée à part : une erreur sur l'une n'empêche pas les autres et figure dans le bilan.
// Chaque élève reçoit au plus un e-mail, et seulement si un accès vient de s'ouvrir pour lui.
export async function donnerAcces(entree: DonnerAccesInput): Promise<Resultat<BilanDon>> {
  const verifie = donnerAccesSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: verifie.error.issues[0]?.message ?? "Formulaire incomplet." };
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const { emails, tags, duree, fin, inviter, abonnementLab, etiquettes } = verifie.data;
  const liste = separerEmails(emails);
  // Un nom ne vaut que pour une adresse seule.
  const nom = liste.length === 1 ? verifie.data.nom || undefined : undefined;
  const tagsConnus = await prisma.tag.findMany({ where: { cle: { in: tags } }, select: { id: true, cle: true, nom: true } });
  if (tagsConnus.length !== new Set(tags).size) return { ok: false, erreur: "Un groupe d’accès choisi n’existe plus. Rechargez la page." };
  const dateFin = duree === "jusqua" && fin ? finDuJour(fin) : null;

  const bilan: BilanDon = {
    eleves: liste.length,
    crees: 0,
    prolonges: 0,
    retablis: 0,
    abonnements: 0,
    deja: 0,
    emailsEnvoyes: 0,
    echecs: [],
    ids: [],
    tagsPoses: 0,
    automatisations: bilanVide(),
    erreurTags: null,
    administrateurs: [],
  };
  for (const email of liste) {
    let premierOuvert: string | null = null;
    try {
      for (const tag of tagsConnus) {
        const abonne = abonnementLab && tag.cle === CLE_TAG_LAB;
        const { issue, evenements } = await accorderAcces({
          email,
          nom,
          tagId: tag.id,
          tagNom: tag.nom,
          // Un abonné payant n'a pas de fin fixée ici : le webhook Stripe la posera.
          fin: abonne ? null : dateFin,
          // ACHAT permet au webhook du Lab de relier l'accès à l'abonnement par l'e-mail.
          origine: abonne ? "ACHAT" : "MANUEL",
          par: admin.email,
        });
        if (issue === "cree") bilan.crees += 1;
        else if (issue === "prolonge") bilan.prolonges += 1;
        else if (issue === "retabli") bilan.retablis += 1;
        else if (issue === "abonnement") bilan.abonnements += 1;
        else bilan.deja += 1;
        if (issue === "cree" || issue === "retabli") premierOuvert ??= tag.id;
        // Automatisations « groupe d'accès donné » (sans e-mail d'automatisation : l'invitation suffit)
        cumulerBilans(bilan.automatisations, await appliquerEvenementsAcces(evenements));
      }
    } catch (erreur) {
      console.error("[admin] accès non ouvert", email, erreur);
      bilan.echecs.push({ email, raison: "accès non ouvert", genre: "acces" });
      continue;
    }
    if (inviter && premierOuvert) {
      try {
        await envoyerLienBienvenue(email, premierOuvert);
        bilan.emailsEnvoyes += 1;
      } catch (erreur) {
        console.error("[admin] e-mail de bienvenue non envoyé", email, erreur);
        const eleve = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } }).catch(() => null);
        bilan.echecs.push({
          email,
          raison: "accès ouvert, invitation non envoyée",
          genre: "invitation",
          eleveId: eleve?.id ?? null,
          connecte: Boolean(eleve?.emailVerified),
        });
      }
    }
  }
  // Tags à poser : sur chaque élève dont les accès sont ouverts (pas sur une adresse à reprendre), après les invitations.
  // Leurs automatisations s'appliquent sans e-mail d'accès (`silencieux`) : l'invitation suffit. Un échec d'écriture ne
  // pose rien (l'admin les pose depuis la fiche) ; une automatisation en échec est rejouée par le tour.
  let touches: { id: string; email: string; role: "ADMIN" | "ELEVE" }[] = [];
  try {
    touches = (await prisma.user.findMany({ where: { email: { in: liste } }, select: { id: true, email: true, role: true } })).map((u) => ({
      ...u,
      role: u.role === "ADMIN" ? "ADMIN" : "ELEVE",
    }));
    const aTaguer = touches.filter((u) => !bilan.echecs.some((e) => e.genre === "acces" && e.email === u.email)).map((u) => u.id);
    if (etiquettes.length && aTaguer.length) {
      const b = await poserEtiquettes({ etiquetteIds: etiquettes, userIds: aTaguer }, { par: admin.email, silencieux: true });
      bilan.tagsPoses = b.faits;
      cumulerBilans(bilan.automatisations, b.automatisations);
    }
  } catch (erreur) {
    console.error("[admin] tags non posés", erreur);
    if (etiquettes.length) {
      bilan.erreurTags = erreur instanceof ErreurEtiquette ? erreur.message : "Les tags n’ont pas été posés. Posez-les depuis la fiche de l’élève.";
    }
  }
  return {
    ok: true,
    donnees: { ...bilan, ids: touches.map((u) => u.id), administrateurs: touches.filter((u) => u.role === "ADMIN").map((u) => u.email) },
  };
}

// Retire un accès tout de suite. La progression de l'élève est conservée.
// Conditionnel sur retireLe : deux retraits simultanés ne journalisent qu'une fois.
export async function retirerAccesAdmin(entree: { accesId: string }): Promise<Resultat<{ tag: string }>> {
  const verifie = accesIdSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: "Accès inconnu. Rechargez la page." };
  const { accesId } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const acces = await prisma.acces.findUnique({ where: { id: accesId }, select: { userId: true, tag: { select: { nom: true } } } });
  if (!acces) return { ok: false, erreur: "Cet accès n’existe plus. Rechargez la page." };
  const retire = await prisma.$transaction(async (tx) => {
    const { count } = await tx.acces.updateMany({
      where: { id: accesId, retireLe: null },
      data: { retireLe: new Date(), motifRetrait: "Retiré depuis l’administration" },
    });
    if (count) await tx.activite.create({ data: { userId: acces.userId, type: "acces.retire", details: { tag: acces.tag.nom, par: admin.email } } });
    return count > 0;
  });
  // Automatisations « accès terminé » tout de suite plutôt qu'au tour suivant (lib/automatisations.ts) : seulement si
  // l'élève n'a plus d'accès actif à ce groupe. Un échec reste au journal, le tour de chaque minute reprend ce qui n'a pas été vu.
  if (retire) await traiterAccesTermines({ userId: acces.userId }).catch((e: unknown) => console.error("[admin] fins d'accès non traitées", acces.userId, e));
  return { ok: true, donnees: { tag: acces.tag.nom } };
}

// Annule un retrait : l'accès reprend tel qu'il était (même fin éventuelle).
export async function retablirAcces(entree: { accesId: string }): Promise<Resultat<{ tag: string; automatisations: BilanAutomatisations }>> {
  const verifie = accesIdSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: "Accès inconnu. Rechargez la page." };
  const { accesId } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const acces = await prisma.acces.findUnique({
    where: { id: accesId },
    select: { userId: true, tagId: true, fin: true, origine: true, tag: { select: { nom: true } } },
  });
  if (!acces) return { ok: false, erreur: "Cet accès n’existe plus. Rechargez la page." };
  if (acces.fin && acces.fin <= new Date()) {
    return {
      ok: false,
      erreur: `Cet accès a pris fin le ${acces.fin.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}\u202f: donnez plutôt un nouvel accès.`,
    };
  }
  // Rouvert : sa prochaine fin redéclenchera les automatisations « accès terminé ». Un accès donné par un tag et redonné
  // à la main devient un accès manuel (nouvelle référence) : le retrait du tag ne le reprendra plus.
  const versManuel = acces.origine === "AUTOMATISATION";
  const evenements = await prisma.$transaction(async (tx) => {
    const { count } = await tx.acces.updateMany({
      where: { id: accesId, retireLe: { not: null } },
      data: { retireLe: null, motifRetrait: null, finTraiteeLe: null, ...(versManuel ? { origine: "MANUEL", reference: `manuel:${randomUUID()}` } : {}) },
    });
    if (count) {
      await tx.activite.create({
        data: {
          userId: acces.userId,
          type: "acces.retabli",
          details: { tag: acces.tag.nom, par: admin.email, ...(versManuel ? { origine: "MANUEL", avant: "AUTOMATISATION" } : {}) },
        },
      });
    }
    // Rouvert : « groupe d'accès donné » s'il n'en avait pas d'autre actif
    return count ? evenementsAccesDonne(tx, [{ accesId, userId: acces.userId, tagId: acces.tagId }], { origine: admin.email }) : [];
  });
  return { ok: true, donnees: { tag: acces.tag.nom, automatisations: await appliquerEvenementsAcces(evenements) } };
}

// Nouveau lien de connexion : pour un élève qui n'a jamais ouvert son invitation (menu de la ligne), ou depuis un accès
// de sa fiche (`accesId`), dont l'e-mail souhaite alors la bienvenue dans ce groupe d'accès (invitation qui n'était pas partie).
export async function renvoyerInvitation(entree: { userId: string; accesId?: string }): Promise<Resultat<{ email: string }>> {
  const verifie = eleveIdSchema.safeParse({ userId: entree.userId });
  const accesVerifie = entree.accesId === undefined ? null : accesIdSchema.safeParse({ accesId: entree.accesId });
  if (!verifie.success || accesVerifie?.success === false) return { ok: false, erreur: "Élève inconnu. Rechargez la page." };
  const { userId } = verifie.data;
  const accesId = accesVerifie?.data?.accesId;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const eleve = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      acces: { where: { ...accesActif(), ...(accesId ? { id: accesId } : {}) }, orderBy: { createdAt: "asc" }, take: 1, select: { tagId: true } },
    },
  });
  if (!eleve) return { ok: false, erreur: "Cet élève n’existe plus. Rechargez la page." };
  if (!eleve.acces.length) {
    return {
      ok: false,
      erreur: accesId ? "Cet accès n’est plus actif. Rechargez la page." : "Cet élève n’a aucun accès actif\u202f: donnez-lui d’abord un accès.",
    };
  }
  // Adresse en .invalid (compte d'aperçu, élève fictif) : envoyerEmail n'y envoie rien, ne pas annoncer « envoyé ».
  if (adresseSansEnvoi(eleve.email)) {
    return { ok: false, erreur: `${eleve.email} est une adresse en .invalid\u202f: aucun e-mail n’y part.` };
  }
  try {
    await envoyerLienBienvenue(eleve.email, eleve.acces[0].tagId);
  } catch (erreur) {
    console.error("[admin] invitation non renvoyée", eleve.email, erreur);
    return { ok: false, erreur: "L’e-mail n’est pas parti. Réessayez dans un instant." };
  }
  // Noté sur la fiche (et compté par la relance en masse, qui laisse de côté un élève relancé ces 7 derniers jours).
  await prisma.activite
    .create({ data: { userId, type: ACTIVITE_INVITATION.une, details: { par: admin.email } } })
    .catch((e: unknown) => console.error("[admin] invitation renvoyée non notée", userId, e));
  return { ok: true, donnees: { email: eleve.email } };
}

// Relance en masse (vue « À relancer » de la liste : accès actif, jamais connecté) : un nouveau lien de connexion pour
// chaque élève du lot du jour (lib/eleves.ts, planRelances : 20 par jour au plus, les plus anciens inscrits d'abord, sans
// ceux relancés ces 7 derniers jours ; une adresse en .invalid reçoit son lien sans e-mail). `attendu` : la taille du lot annoncée par la
// fenêtre ; si la liste a changé entre-temps, rien ne part et la fenêtre le dit.
// Chaque relance est réservée avant l'envoi (journal `invitation.relancee`, sous verrou : deux onglets ne relancent pas
// deux fois les mêmes élèves) et libérée si l'e-mail ne part pas. Envois espacés de 600 ms : l'offre gratuite de Resend
// refuse plus de 2 requêtes par seconde.
const relanceSchema = z.object({ recherche: rechercheElevesSchema.omit({ page: true, filtre: true }), attendu: z.number().int().min(1).max(100) });
// `envoyes` : liens créés (adresses en .invalid comprises, `invalides` dit combien d'entre eux n'ont reçu aucun e-mail).
export type BilanRelance = { envoyes: number; echecs: string[]; recents: number; invalides: number; restent: number };

export async function relancerInvitations(entree: z.input<typeof relanceSchema>): Promise<Resultat<BilanRelance>> {
  const verifie = relanceSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: "Demande invalide. Rechargez la page." };
  const admin = await estAdmin();
  if (!admin) return REFUS;
  const { recherche, attendu } = verifie.data;

  const plan = await planRelances(recherche);
  if (plan.lot.length !== attendu) {
    return {
      ok: false,
      erreur: plan.lot.length
        ? `La liste a changé${FINE}: ${plan.lot.length} élève${plan.lot.length > 1 ? "s" : ""} à relancer aujourd’hui au lieu de ${attendu}. Rechargez la page pour revoir le compte.`
        : `Plus personne à relancer aujourd’hui dans cette liste. Rechargez la page.`,
    };
  }
  // Réservation sous verrou : seuls les élèves sans relance récente (relue ici) sont gardés.
  const depuis = new Date(Date.now() - JOURS_ENTRE_RELANCES * 86_400_000);
  const reserves = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('admin.relance-invitations'))`;
    const deja = new Set(
      (
        await tx.activite.findMany({
          where: { userId: { in: plan.lot.map((e) => e.id) }, type: { in: Object.values(ACTIVITE_INVITATION) }, createdAt: { gt: depuis } },
          select: { userId: true },
        })
      ).map((a) => a.userId),
    );
    const lot = plan.lot.filter((e) => !deja.has(e.id));
    const notes = [];
    for (const e of lot)
      notes.push({
        ...e,
        activite: (await tx.activite.create({ data: { userId: e.id, type: ACTIVITE_INVITATION.masse, details: { par: admin.email } }, select: { id: true } }))
          .id,
      });
    return notes;
  });

  const bilan: BilanRelance = {
    envoyes: 0,
    echecs: [],
    recents: plan.recents + plan.lot.length - reserves.length,
    invalides: reserves.filter((e) => adresseSansEnvoi(e.email)).length,
    restent: plan.envoyables - plan.lot.length,
  };
  for (const [i, e] of reserves.entries()) {
    if (i) await new Promise((fin) => setTimeout(fin, 600));
    try {
      await envoyerLienBienvenue(e.email, e.tagId);
      bilan.envoyes += 1;
    } catch (erreur) {
      console.error("[admin] relance non envoyée", e.email, erreur);
      bilan.echecs.push(e.email);
      await prisma.activite
        .delete({ where: { id: e.activite } })
        .catch((x: unknown) => console.error("[admin] réservation de relance non libérée", e.activite, x));
    }
  }
  return { ok: true, donnees: bilan };
}

// Corrige le nom d'un élève (un nom tiré de l'adresse, « Jdupont », ou mal orthographié). Repris dans les e-mails,
// les commentaires et l'accueil de l'élève ; journalisé dans son activité.
export async function renommerEleve(entree: RenommerEleveInput): Promise<Resultat<{ nom: string }>> {
  const verifie = renommerEleveSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: verifie.error.issues[0]?.message ?? "Nom invalide." };
  const { userId, nom } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  if (!eleve) return { ok: false, erreur: "Cet élève n’existe plus. Rechargez la page." };
  if (eleve.name === nom) return { ok: true, donnees: { nom } };
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { name: nom } }),
    prisma.activite.create({ data: { userId, type: "eleve.renomme", details: { avant: eleve.name, apres: nom, par: admin.email } } }),
  ]);
  return { ok: true, donnees: { nom } };
}

// « Modifier l'élève » (menu « … » de sa fiche) : son nom et l'adresse avec laquelle il se connecte. Aucun e-mail ne
// part : l'équipe corrige une faute de frappe ou reprend l'adresse que l'élève lui a donnée. L'adresse d'un compte
// administrateur ne change pas d'ici. Les liens de connexion encore valables pour l'ancienne adresse sont effacés.
export async function modifierEleve(entree: ModifierEleveInput): Promise<Resultat<{ nom: string; email: string }>> {
  const verifie = modifierEleveSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: verifie.error.issues[0]?.message ?? "Saisie invalide." };
  const { userId, nom, email } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;

  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, role: true } });
  if (!eleve) return { ok: false, erreur: "Cet élève n’existe plus. Rechargez la page." };
  const nouvelleAdresse = email !== eleve.email.toLowerCase();
  if (nouvelleAdresse) {
    if (eleve.role === "ADMIN") return { ok: false, erreur: "L’adresse d’un compte administrateur ne se change pas d’ici." };
    if (email.endsWith(DOMAINE_APERCU)) return { ok: false, erreur: "Cette adresse est réservée à l’aperçu. Choisissez-en une autre." };
    const prise = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, NOT: { id: userId } }, select: { id: true } });
    if (prise) return { ok: false, erreur: "Cette adresse est déjà celle d’un autre compte." };
  }
  if (eleve.name === nom && !nouvelleAdresse) return { ok: true, donnees: { nom, email: eleve.email } };

  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { name: nom, ...(nouvelleAdresse ? { email } : {}) } }),
      ...(eleve.name === nom
        ? []
        : [prisma.activite.create({ data: { userId, type: "eleve.renomme", details: { avant: eleve.name, apres: nom, par: admin.email } } })]),
      ...(nouvelleAdresse
        ? [
            prisma.activite.create({ data: { userId, type: "eleve.adresse_modifiee", details: { avant: eleve.email, apres: email, par: admin.email } } }),
            prisma.verification.deleteMany({ where: { value: { contains: JSON.stringify(eleve.email), mode: "insensitive" } } }),
          ]
        : []),
    ]);
  } catch (erreur) {
    // Deux enregistrements en même temps sur la même adresse : la contrainte d'unicité tranche.
    if (erreur instanceof Error && "code" in erreur && erreur.code === "P2002") return { ok: false, erreur: "Cette adresse est déjà celle d’un autre compte." };
    throw erreur;
  }
  return { ok: true, donnees: { nom, email: nouvelleAdresse ? email : eleve.email } };
}

// « Supprimer l'élève » (menu « … » de sa fiche) : même suppression que « Supprimer mon compte » (lib/compte.ts), avec
// les mêmes refus, demandée par l'équipe. L'administrateur recopie l'adresse de l'élève pour confirmer. Aucun e-mail
// ne part à l'élève ; ses fichiers sont effacés de R2 après la réponse.
export async function supprimerEleve(entree: SupprimerEleveInput): Promise<Resultat<{ nom: string }>> {
  const verifie = supprimerEleveSchema.safeParse(entree);
  if (!verifie.success) return { ok: false, erreur: verifie.error.issues[0]?.message ?? "Recopiez l’adresse e-mail de l’élève pour confirmer." };
  const { userId, confirmation } = verifie.data;
  const admin = await estAdmin();
  if (!admin) return REFUS;
  if (userId === admin.id) return { ok: false, erreur: REFUS_SUPPRESSION_ADMIN.admin };

  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (!eleve) return { ok: false, erreur: REFUS_SUPPRESSION_ADMIN.introuvable };
  if (confirmation !== eleve.email.toLowerCase()) return { ok: false, erreur: "Ce n’est pas l’adresse de cet élève." };

  let issue: Awaited<ReturnType<typeof supprimerCompte>>;
  try {
    issue = await supprimerCompte(userId);
  } catch (erreur) {
    console.error(`[compte] suppression par l’équipe impossible (${userId})`, erreur);
    return { ok: false, erreur: "La suppression n’a pas abouti. Réessayez dans un instant." };
  }
  if (!issue.ok) return { ok: false, erreur: REFUS_SUPPRESSION_ADMIN[issue.raison] };
  console.info(`[compte] compte supprimé par l’équipe (${userId}, par ${admin.id})`);

  const { fichiers } = issue;
  after(async () => {
    // Dépôts d'atelier et captures des commentaires ; un fichier qui résiste reste nommé dans les journaux.
    await Promise.all(fichiers.map((f) => supprimerObjet(f).catch((erreur) => console.error(`[compte] fichier non effacé de R2 : ${f}`, erreur))));
  });
  return { ok: true, donnees: { nom: eleve.name } };
}
