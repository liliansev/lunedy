import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { nomDuFichier } from "@/lib/atelier";
import { formationsDeLEleve } from "@/lib/catalogue";
import { prisma } from "@/lib/db";
import { CLE_TAG_LAB } from "@/lib/lab";
import { marque } from "@/lib/marque";
import { jetonDesabonnementSchema } from "@/lib/validations/compte";
import { urlApp } from "@/lib/organisme/contexte";
import { secretOrganisme } from "@/lib/organisme/secret";

// Portail client Stripe, réglé dans Stripe (historique des factures, carte bancaire, résiliation du Lab en fin de
// période) : l'élève y saisit l'adresse de son achat, Stripe lui envoie un lien de connexion. Adresse publique, pas un
// secret : STRIPE_PORTAIL_URL (lib/marque.ts) ; sans elle, aucun lien.
// Lu à chaque usage : portail de l'organisme courant (lib/marque.ts)
export const portailStripe = () => marque.portailStripe;

// L'adresse du compte est proposée d'avance ; l'élève la change si son achat est sous une autre.
export function lienPortail(email: string) {
  const portail = portailStripe();
  if (!portail) return null;
  const url = new URL(portail);
  url.searchParams.set("prefilled_email", email);
  return url.toString();
}

// Espace client de Creem, qui vend les offres depuis le 2026-12-05 (lib/creem.ts) : l'élève s'y connecte avec l'adresse
// de son achat (lien par e-mail) et y trouve ses factures, sa carte et son abonnement. Adresse publique, la même pour
// tous les marchands de Creem ; rien n'y est prérempli (pas d'adresse e-mail dans un lien vers un tiers).
export const PORTAIL_CREEM = "https://www.creem.io/portal/login";

// Accès venu d'un achat chez Creem : relié à un abonnement Creem, ou référence de session Creem (ch_… ; celles de Stripe
// commencent par cs_). Les achats d'essai (offre « de test », lib/creem.ts) n'ont pas de facture dans cet espace.
const ACHAT_CREEM = {
  origine: "ACHAT",
  OR: [{ abonnementCreemId: { not: null } }, { reference: { startsWith: "ch_" } }],
  NOT: { offre: { creemTest: true } },
} satisfies Prisma.AccesWhereInput;

// Où sont les factures de l'élève. Chez Creem dès qu'il y a acheté. Chez Stripe (portail de la marque) seulement s'il a
// un ancien accès payé là-bas : achat d'avant Creem (site, automatisation de vente), import de Circle ou abonnement
// Stripe (le Lab). Un compte sans aucun achat n'a rien à facturer : plus de lien vers Stripe par défaut. Les achats
// d'essai Creem (offre « de test ») n'ouvrent aucun des deux.
export async function facturation(userId: string): Promise<{ creem: boolean; stripe: boolean }> {
  const [creem, ailleurs] = await Promise.all([
    prisma.acces.count({ where: { userId, ...ACHAT_CREEM } }),
    prisma.acces.count({
      where: {
        userId,
        OR: [
          { origine: "IMPORT_CIRCLE" },
          { abonnementStripeId: { not: null } },
          { origine: "ACHAT", abonnementCreemId: null, NOT: { reference: { startsWith: "ch_" } } },
        ],
      },
    }),
  ]);
  return { creem: creem > 0, stripe: Boolean(portailStripe()) && ailleurs > 0 };
}

// Abonnements qui prélèvent encore l'élève, par prestataire : accès actif sans date de fin, relié à un abonnement
// Stripe (Lab, ou tag vendu au mois ou à l'année) ou Creem (formule mensuelle ou annuelle, lib/webhook-creem.ts). Un
// abonnement résilié a une date de fin (lib/lab.ts) : il ne compte plus. Les accès Lab importés de Circle sans
// abonnement relié ne comptent pas : presque tous ne sont pas payés (un seul abonné Stripe au Lab, relié par la
// migration Circle).
async function abonnementsEnCours(userId: string) {
  const enCours = (relie: Prisma.AccesWhereInput) => prisma.acces.count({ where: { userId, ...relie, AND: [accesActif(), { fin: null }] } });
  const [stripe, creem] = await Promise.all([enCours({ abonnementStripeId: { not: null } }), enCours({ abonnementCreemId: { not: null } })]);
  return { stripe: stripe > 0, creem: creem > 0 };
}

// Accès actif au Lab : `fin` quand il se ferme à une date (abonnement résilié, accès daté) ; `abonnement` quand un
// abonnement Stripe relié le renouvelle, sinon c'est un accès ouvert sans paiement suivi (import Circle, accès donné).
async function accesAuLab(userId: string) {
  const acces = await prisma.acces.findMany({
    where: { userId, tag: { cle: CLE_TAG_LAB }, ...accesActif() },
    select: { fin: true, abonnementStripeId: true },
  });
  if (!acces.length) return null;
  const ouverts = acces.filter((a) => !a.fin);
  return {
    fin: ouverts.length ? null : new Date(Math.max(...acces.map((a) => a.fin!.getTime()))),
    abonnement: ouverts.some((a) => a.abonnementStripeId),
  };
}

// Page « Mon compte » : depuis quand, ce qui est ouvert et où en est l'élève, ses préférences, et si la suppression
// doit attendre une résiliation.
// Profil imprimé sur les attestations (« Mon compte », carte de l'accueil, onglet Attestations) ; `confirmeLe` : profil
// enregistré ou carte de l'accueil fermée (« Plus tard ») ; `aOuvertUneLecon` : au moins une leçon ouverte sur la
// plateforme (VisiteJour), ce que ne dit pas la progression reprise de Circle.
export async function lireProfil(userId: string) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { societe: true, adressePostale: true, profilConfirmeLe: true, visites: { take: 1, select: { jour: true } } },
  });
  return {
    societe: u?.societe ?? null,
    adresse: u?.adressePostale ?? null,
    confirmeLe: u?.profilConfirmeLe ?? null,
    aOuvertUneLecon: Boolean(u?.visites.length),
  };
}

export async function lireCompte(userId: string) {
  const [user, formations, lab, abonnements, factures] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { createdAt: true, notifCommentaires: true, enchainementAuto: true, emailsAutomatisations: true },
    }),
    formationsDeLEleve(userId),
    accesAuLab(userId),
    abonnementsEnCours(userId),
    facturation(userId),
  ]);
  return {
    membreDepuis: user.createdAt,
    // Même pourcentage que la carte de la formation : leçons terminées sur leçons publiées, jalons exclus
    formations: formations.map(({ id, slug, titre, motTitre, couleur, acces, terminees, totalLecons }) => ({
      id,
      slug,
      titre,
      // Pastille de la formation (components/eleve/pastille-formation.tsx)
      motTitre,
      couleur,
      acces,
      progression: totalLecons ? Math.round((terminees / totalLecons) * 100) : 0,
    })),
    lab,
    // Abonnement qui court encore, et chez qui le résilier ; où se lisent les factures
    abonnements,
    factures,
    preferences: { notifCommentaires: user.notifCommentaires, enchainementAuto: user.enchainementAuto, emailsAutomatisations: user.emailsAutomatisations },
  };
}

export type Compte = Awaited<ReturnType<typeof lireCompte>>;

export type RaisonRefusSuppression = "introuvable" | "admin" | "formateur" | "jury" | "abonnement" | "formation";

type IssueSuppression = { ok: true; fichiers: string[]; factures: Awaited<ReturnType<typeof facturation>> } | { ok: false; raison: RaisonRefusSuppression };

// Ce qui empêche de supprimer un compte, ou null : la même règle pour l'élève (« Mon compte ») et pour l'équipe (menu
// « … » de la fiche d'un élève, qui la montre avant de demander la confirmation).
export async function freinSuppression(userId: string): Promise<RaisonRefusSuppression | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) return "introuvable";
  // Le compte de l'équipe porte l'administration : il ne se supprime ni depuis l'espace élève ni depuis une fiche.
  if (user.role === "ADMIN") return "admin";
  // Un formateur a signé des émargements et anime des sessions : l'organisme retire d'abord son rôle (page Équipe).
  if (user.role === "FORMATEUR") return "formateur";
  // Un juré (épreuves de certification) a noté et signé des grilles, preuves que l'organisme conserve : l'organisme
  // retire d'abord son rôle (page Équipe). Un ancien juré repassé élève garde ses désignations signées (la base refuse
  // d'effacer le compte) : même refus, avec la bonne raison, plutôt qu'un échec à la suppression.
  if (user.role === "JURY" || (await prisma.passageJure.count({ where: { userId } }))) return "jury";
  // Sans compte, l'élève continuerait de payer : l'abonnement se résilie d'abord chez le prestataire (Stripe, Creem).
  const abonnements = await abonnementsEnCours(userId);
  if (abonnements.stripe || abonnements.creem) return "abonnement";
  // Stagiaire d'une session (pack Qualiopi) : ses émargements, réponses aux questionnaires et heures réalisées sont des
  // preuves que l'organisme doit conserver (obligation légale, article 17.3 b du RGPD) ; la suppression se demande à
  // l'organisme, qui l'applique à la fin de la durée de conservation.
  if (await prisma.inscription.count({ where: { userId } })) return "formation";
  return null;
}

// Raison du refus, dite à l'équipe (fiche d'un élève) : ce qui bloque et ce qu'il faut faire d'abord.
export const REFUS_SUPPRESSION_ADMIN: Record<RaisonRefusSuppression, string> = {
  introuvable: "Ce compte n’existe plus. Rechargez la page.",
  admin: "Un compte administrateur ne se supprime pas depuis sa fiche.",
  formateur: "C’est un compte de formateur : retirez d’abord son rôle dans Réglages, onglet Équipe.",
  jury: "Ce compte est celui d’un juré, ou a signé des grilles de certification, preuves que l’organisme conserve : il ne se supprime pas d’ici.",
  abonnement: "Un abonnement payant est en cours. Résiliez-le d’abord chez Stripe ou Creem, sinon l’élève continuerait de payer.",
  formation: "Ce compte est inscrit à une session de formation : ses émargements et ses évaluations sont des preuves à conserver.",
};

// Supprime le compte et tout ce qui s'y rattache (accès, progression, notes, quiz, dépôts, captures, rappels, présences
// aux lives, sujets de projet, journal, sessions) ; ses questions et réponses sous les leçons restent, sans auteur
// (« Ancien élève ») et sans leurs captures, avec les réponses des autres, comme les sujets de vidéos et les thèmes de
// lives qu'il a proposés (schéma : cascade, et SetNull pour ces trois-là). Les factures restent chez le prestataire de
// paiement (Creem ou Stripe) : `factures` dit lequel, relevé avant la suppression, pour la page d'au revoir. Renvoie
// aussi les fichiers à effacer de R2 une fois la suppression faite : dépôts d'atelier et captures des commentaires
// (leurs lignes partent avec le compte).
export async function supprimerCompte(userId: string): Promise<IssueSuppression> {
  const raison = await freinSuppression(userId);
  if (raison) return { ok: false, raison };
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      depots: { where: { fichier: { not: null } }, select: { fichier: true } },
      imagesCommentaires: { select: { cle: true } },
    },
  });
  if (!user) return { ok: false, raison: "introuvable" };
  const factures = await facturation(userId);
  // Les liens de connexion non utilisés (table de Better-Auth, sans lien avec le compte) gardent l'adresse : effacés aussi.
  await prisma.$transaction([
    prisma.user.delete({ where: { id: userId } }),
    prisma.verification.deleteMany({ where: { value: { contains: JSON.stringify(user.email), mode: "insensitive" } } }),
  ]);
  return { ok: true, factures, fichiers: [...user.depots.flatMap((d) => (d.fichier ? [d.fichier] : [])), ...user.imagesCommentaires.map((i) => i.cle)] };
}

const LECON = { select: { titre: true, module: { select: { formation: { select: { titre: true } } } } } } as const;
const ouLecon = (l: { titre: string; module: { formation: { titre: string } } }) => `${l.module.formation.titre} › ${l.titre}`;

// Données personnelles de l'élève, lisibles telles quelles (droit d'accès et de portabilité du RGPD).
export async function donneesDeLEleve(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      societe: true,
      adressePostale: true,
      createdAt: true,
      notifCommentaires: true,
      enchainementAuto: true,
      emailsAutomatisations: true,
      acces: { orderBy: { debut: "asc" }, select: { tag: { select: { nom: true } }, origine: true, debut: true, fin: true, retireLe: true } },
      // Tags posés par l'équipe (étiquettes de segmentation, lib/etiquettes.ts) : données personnelles, donc exportées
      etiquettes: { orderBy: { createdAt: "asc" }, select: { etiquette: { select: { nom: true } }, source: true, createdAt: true } },
      progressions: {
        orderBy: { updatedAt: "asc" },
        select: { lecon: LECON, statut: true, positionSecondes: true, etat: true, termineeLe: true, updatedAt: true },
      },
      notes: { orderBy: { createdAt: "asc" }, select: { lecon: LECON, secondes: true, texte: true, createdAt: true } },
      // Sujets de vidéos proposés depuis /aide : gardés sans auteur après la suppression du compte, comme les questions
      suggestions: { orderBy: { createdAt: "asc" }, select: { texte: true, createdAt: true, traiteeLe: true } },
      // Supprimés compris : leur texte reste en base (un message supprimé qui a des réponses reste en place)
      commentaires: { orderBy: { createdAt: "asc" }, select: { lecon: LECON, texte: true, secondes: true, createdAt: true, supprimeLe: true } },
      // Captures envoyées : date, poids et format, sans leur adresse (l'image se revoit sous la leçon)
      imagesCommentaires: {
        orderBy: { createdAt: "asc" },
        select: { createdAt: true, taille: true, type: true, largeur: true, hauteur: true, commentaire: { select: { lecon: LECON, supprimeLe: true } } },
      },
      mentions: { select: { luLe: true, commentaire: { select: { lecon: LECON, createdAt: true } } } },
      tentatives: { orderBy: { createdAt: "asc" }, select: { lecon: LECON, score: true, reussie: true, reponses: true, createdAt: true } },
      depots: {
        orderBy: { createdAt: "asc" },
        select: { lecon: LECON, lien: true, fichier: true, message: true, statut: true, correction: true, createdAt: true, corrigeLe: true },
      },
      rappels: { orderBy: { createdAt: "asc" }, select: { evenement: { select: { titre: true, debut: true } }, createdAt: true, envoyeLe: true } },
      // Bootcamps (espace d'un tag) : présences aux lives (notées au clic sur « Rejoindre » ou cochées par l'équipe),
      // sujets de projet avec le retour de l'équipe, thèmes proposés pour les lives (gardés sans auteur après la suppression)
      presencesLives: {
        orderBy: { createdAt: "asc" },
        select: { evenement: { select: { titre: true, debut: true } }, source: true, createdAt: true },
      },
      sujetsProjet: {
        orderBy: { createdAt: "asc" },
        select: { tag: { select: { nom: true } }, texte: true, statut: true, commentaire: true, traiteLe: true, createdAt: true, updatedAt: true },
      },
      themesLives: {
        orderBy: { createdAt: "asc" },
        select: { evenement: { select: { titre: true, debut: true } }, texte: true, createdAt: true, traiteLe: true },
      },
      visites: { orderBy: { jour: "asc" }, select: { jour: true } },
      activites: { orderBy: { createdAt: "asc" }, select: { type: true, createdAt: true } },
      attestations: { orderBy: { emiseLe: "asc" }, select: { code: true, type: true, emiseLe: true, contenu: true } },
    },
  });
  return {
    exporteLe: new Date(),
    compte: { nom: u.name, email: u.email, entreprise: u.societe, adressePostale: u.adressePostale, creeLe: u.createdAt },
    preferences: { emailsDeReponsesEtMentions: u.notifCommentaires, leconSuivanteEnFinDeVideo: u.enchainementAuto, emailsDeLEquipe: u.emailsAutomatisations },
    acces: u.acces.map((a) => ({ groupeDAcces: a.tag.nom, origine: a.origine, debut: a.debut, fin: a.fin, retireLe: a.retireLe })),
    tags: u.etiquettes.map((e) => ({ tag: e.etiquette.nom, poseLe: e.createdAt, source: e.source })),
    progression: u.progressions.map(({ lecon, ...p }) => ({ lecon: ouLecon(lecon), ...p })),
    notes: u.notes.map(({ lecon, ...n }) => ({ lecon: ouLecon(lecon), ...n })),
    questionsEtReponses: u.commentaires.map(({ lecon, ...c }) => ({ lecon: ouLecon(lecon), ...c })),
    captures: u.imagesCommentaires.map(({ commentaire, createdAt, taille, type, largeur, hauteur }) => ({
      envoyeeLe: createdAt,
      octets: taille,
      format: type,
      largeur,
      hauteur,
      lecon: commentaire ? ouLecon(commentaire.lecon) : null,
      etat: !commentaire ? "jamais publiée" : commentaire.supprimeLe ? "message supprimé" : "publiée",
    })),
    mentionsRecues: u.mentions.map((m) => ({ lecon: ouLecon(m.commentaire.lecon), le: m.commentaire.createdAt, luLe: m.luLe })),
    quiz: u.tentatives.map(({ lecon, ...t }) => ({ lecon: ouLecon(lecon), ...t })),
    ateliers: u.depots.map(({ lecon, fichier, ...d }) => ({ lecon: ouLecon(lecon), fichier: fichier ? nomDuFichier(fichier) : null, ...d })),
    rappelsDeLives: u.rappels.map((r) => ({ live: r.evenement.titre, debut: r.evenement.debut, demandeLe: r.createdAt, envoyeLe: r.envoyeLe })),
    presencesAuxLives: u.presencesLives.map((p) => ({
      live: p.evenement.titre,
      debut: p.evenement.debut,
      noteeLe: p.createdAt,
      par: p.source === "REJOINDRE" ? "clic sur Rejoindre" : "l’équipe",
    })),
    sujetsDeProjet: u.sujetsProjet.map((sp) => ({
      groupeDAcces: sp.tag.nom,
      texte: sp.texte,
      statut: sp.statut === "VALIDE" ? "validé" : sp.statut === "A_REVOIR" ? "à revoir" : "en attente",
      retourDeLEquipe: sp.commentaire,
      traiteLe: sp.traiteLe,
      deposeLe: sp.createdAt,
      modifieLe: sp.updatedAt,
    })),
    themesProposesPourLesLives: u.themesLives.map((t) => ({
      live: t.evenement.titre,
      debut: t.evenement.debut,
      texte: t.texte,
      le: t.createdAt,
      traiteLe: t.traiteLe,
    })),
    sujetsProposes: u.suggestions.map((sg) => ({ texte: sg.texte, le: sg.createdAt, traiteLe: sg.traiteeLe })),
    // Attestations éditées (lib/attestations), avec ce qu'elles impriment
    attestations: u.attestations.map((a) => ({
      numero: a.code,
      type: a.type === "FIN" ? "fin de formation" : "inscription",
      editeeLe: a.emiseLe,
      contenu: a.contenu,
    })),
    joursDeVisite: u.visites.map((v) => v.jour.toISOString().slice(0, 10)),
    journal: u.activites,
  };
}

// ——— Désabonnement des e-mails de réponses et de mentions, et des e-mails d'automatisations

// Deux sujets : les réponses et mentions sous les leçons (`notifCommentaires`), les e-mails écrits par l'équipe et
// envoyés par une automatisation (`emailsAutomatisations`). Chacun a sa préférence et sa signature.
export type SujetDesabonnement = "commentaires" | "automatisations";
const PREFERENCE = { commentaires: "notifCommentaires", automatisations: "emailsAutomatisations" } as const;
export const sujetDesabonnement = (brut: unknown): SujetDesabonnement => (brut === "automatisations" ? "automatisations" : "commentaires");

// Jeton du lien « Ne plus recevoir ces e-mails » : l'identifiant de l'élève et sa signature HMAC (secret de l'organisme, lib/organisme/secret.ts),
// propre au sujet. Sans session ni expiration courte : un e-mail se relit des semaines plus tard. Il ne sert qu'à couper
// ces e-mails-là. Le sujet voyage à côté du jeton (`sujet=automatisations`) ; absent, ce sont les commentaires (liens
// déjà envoyés).
const signer = (userId: string, sujet: SujetDesabonnement) =>
  createHmac("sha256", secretOrganisme()).update(`desabonnement:${sujet}:${userId}`).digest("base64url");

function adresseDesabonnement(chemin: string, userId: string, sujet: SujetDesabonnement) {
  const url = new URL(chemin, urlApp());
  url.searchParams.set("jeton", `${userId}.${signer(userId, sujet)}`);
  if (sujet !== "commentaires") url.searchParams.set("sujet", sujet);
  return url.toString();
}

export function lienDesabonnement(userId: string, sujet: SujetDesabonnement = "commentaires") {
  return adresseDesabonnement("/connexion/desabonnement", userId, sujet);
}

// En-têtes du désabonnement en un clic (RFC 8058) : la messagerie envoie un POST à la route, sans passer par la page.
export function entetesDesabonnement(userId: string, sujet: SujetDesabonnement = "commentaires") {
  return { "List-Unsubscribe": `<${adresseDesabonnement("/api/compte/desabonnement", userId, sujet)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

// L'élève désigné par un jeton, s'il est bien signé pour ce sujet et que le compte existe encore. Comparaison à temps
// constant. `actif` : la préférence du sujet est encore allumée.
export async function eleveDuJeton(brut: unknown, sujet: SujetDesabonnement = "commentaires") {
  const v = jetonDesabonnementSchema.safeParse(brut);
  if (!v.success) return null;
  const [userId, signature] = v.data.split(".");
  const attendue = Buffer.from(signer(userId, sujet));
  const recue = Buffer.from(signature);
  if (recue.length !== attendue.length || !timingSafeEqual(recue, attendue)) return null;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, notifCommentaires: true, emailsAutomatisations: true } });
  return u ? { id: u.id, actif: u[PREFERENCE[sujet]] } : null;
}

// Coupe les e-mails du sujet depuis le lien de l'e-mail (page ou un clic de la messagerie), journalisé. « Mon compte »
// les rallume.
export async function couperNotifications(userId: string, par: "lien" | "un-clic", sujet: SujetDesabonnement = "commentaires") {
  const cle = PREFERENCE[sujet];
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { [cle]: false } }),
    prisma.activite.create({ data: { userId, type: "compte.preference", details: { [cle]: false, par } } }),
  ]);
}
