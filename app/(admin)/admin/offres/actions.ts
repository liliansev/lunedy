"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ErreurAcces, ouvrirAccesParOffre } from "@/lib/acces";
import {
  ajouterFormule,
  archiverOffre,
  desarchiverOffre,
  type IssueFormule,
  messageErreurStripe,
  OFFRE_ARCHIVEE,
  rattrapageDesLiens,
  remettreFormuleEnVente,
  renommerProduit,
  retirerFormule,
  synchroniserLiens,
} from "@/lib/offres";
import { prisma } from "@/lib/db";
import { utilisateurCourant } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import {
  ajouterParticipantSchema,
  archiverOffreSchema,
  creerOffreSchema,
  type CreerOffreInput,
  dupliquerOffreSchema,
  type DupliquerOffreInput,
  type FormuleInput,
  formuleSchema,
  type FormulaireInscriptionsInput,
  offreIdSchema,
  type ParticipantInput,
  publicationVitrineSchema,
  type PublicationVitrineInput,
  remiseEnVenteSchema,
  retraitFormuleSchema,
  tagsOffreSchema,
  type TagsOffreInput,
} from "@/lib/validations/offres";
import {
  type ApresAchatEntree,
  enregistrerApresAchatSchema,
  enregistrerInscriptionsSchema,
  enregistrerVitrineSchema,
  type VitrineEntree,
} from "@/lib/validations/vitrines";
import {
  creerOffre,
  dupliquerOffre,
  ecrireApresAchat,
  ecrireInscriptions,
  ecrireOffreDeTest,
  ecrirePublication,
  ecrireTagsOffre,
  ecrireVitrine,
  ErreurVitrine,
  invaliderOffre,
  supprimerOffre,
} from "@/lib/vitrines";

// Actions de la page d'une offre (/admin/offres) : création, groupes d'accès donnés, formules (Stripe), inscriptions, vitrine,
// participants, suppression. Chacune valide son entrée (Zod) puis vérifie le rôle avant d'écrire.

// `champ` : le message va sous ce champ du formulaire plutôt qu'en pied.
type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string; champ?: "slug" | "nom" | "tags" };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
// Écriture refusée par la base, cause inconnue : l'erreur est journalisée avec son contexte, l'interface dit quoi refaire.
const echec = (quoi: string) => ({ ok: false as const, erreur: `${quoi} Réessayez dans un instant.` });
const refusVitrine = (erreur: ErreurVitrine) => ({ ok: false as const, erreur: erreur.message, ...(erreur.champ ? { champ: erreur.champ } : {}) });

// Même vérification que les autres actions de l'administration : un refus explicite plutôt qu'une page introuvable.
async function admin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

// Liens de paiement réalignés sur les inscriptions après un changement (places, participant) ; un refus de Stripe
// n'annule rien : il revient en avertissement, et le tour des inscriptions (instrumentation.ts, avec une clé Stripe
// seulement) rattrape.
async function aligner(offreId: string, quoi: string) {
  try {
    const { changes } = await synchroniserLiens(offreId);
    return { eteints: changes.filter((c) => !c.actif).length, rallumes: changes.filter((c) => c.actif).length, avertissement: null };
  } catch (erreur) {
    console.error(`[offres] liens de paiement non alignés sur les inscriptions (offre ${offreId})`, erreur);
    return {
      eteints: 0,
      rallumes: 0,
      avertissement: `${quoi}, mais les liens de paiement n’ont pas pu suivre${FINE}: ${
        messageErreurStripe(erreur, `offre ${offreId}`) ?? "erreur inattendue, détail dans le journal du serveur."
      }${rattrapageDesLiens()}`,
    };
  }
}

export async function creerOffreAction(entree: CreerOffreInput): Promise<Resultat<{ id: string }>> {
  const v = creerOffreSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const id = await creerOffre(v.data);
    invaliderOffre(id);
    return { ok: true, donnees: { id } };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] offre non créée (${v.data.nom})`, erreur);
    return echec("L’offre n’a pas été créée.");
  }
}

// « Dupliquer l'offre » : une copie en brouillon, sans formule (lib/vitrines.ts, dupliquerOffre) ; rend son identifiant
// et ce qui n'a pas été repris, pour le dire.
export type IssueDuplication = { id: string; formules: string[]; groupesArchives: string[]; datesNonReprises: boolean };

export async function dupliquerOffreAction(entree: DupliquerOffreInput): Promise<Resultat<IssueDuplication>> {
  const v = dupliquerOffreSchema.safeParse(entree);
  if (!v.success) return { ...premiereErreur(v.error), champ: "nom" };
  if (!(await admin())) return REFUS;
  try {
    const issue = await dupliquerOffre(v.data.offreId, v.data.nom);
    invaliderOffre(issue.id);
    return { ok: true, donnees: issue };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] offre non dupliquée (${v.data.offreId}, ${v.data.nom})`, erreur);
    return echec("La copie de l’offre n’a pas été créée.");
  }
}

export async function modifierTagsOffre(entree: TagsOffreInput): Promise<Resultat> {
  const v = tagsOffreSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    await ecrireTagsOffre(v.data.offreId, v.data.tags, v.data.durees);
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] groupes d'accès non enregistrés (offre ${v.data.offreId})`, erreur);
    return echec("Les groupes d’accès n’ont pas été enregistrés.");
  }
  invaliderOffre(v.data.offreId);
  return { ok: true, donnees: null };
}

// `avertissement` : la vitrine est enregistrée, mais le produit Stripe n'a pas pu prendre le nouveau nom. La publication
// a son action (publierVitrineAction, étape Publication) : un formulaire de vitrine ouvert avant la publication ne peut
// pas la défaire en enregistrant.
export async function enregistrerVitrine(entree: {
  offreId: string;
  vitrine: VitrineEntree;
}): Promise<Resultat<{ slug: string; avertissement: string | null }>> {
  const v = enregistrerVitrineSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  let ecrite: Awaited<ReturnType<typeof ecrireVitrine>>;
  try {
    ecrite = await ecrireVitrine(v.data.offreId, v.data.vitrine);
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] vitrine non enregistrée (offre ${v.data.offreId}, /offres/${v.data.vitrine.slug})`, erreur);
    return echec("La vitrine n’a pas été enregistrée.");
  }
  // Offre renommée : le produit Stripe suit (page de paiement, factures) ; un échec revient en avertissement.
  const avertissement = ecrite.renommee ? await renommerProduit(v.data.offreId, v.data.vitrine.nom) : null;
  invaliderOffre(v.data.offreId, [ecrite.slug, ecrite.ancienSlug]);
  return { ok: true, donnees: { slug: ecrite.slug, avertissement } };
}

// Étape Publication : la vitrine publiée dans le catalogue des élèves, ou remise en brouillon. Refusée sur une offre
// archivée (offreModifiable), comme l'enregistrement de la vitrine.
export async function publierVitrineAction(entree: PublicationVitrineInput): Promise<Resultat<{ publiee: boolean }>> {
  const v = publicationVitrineSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const { slug } = await ecrirePublication(v.data.offreId, v.data.publiee);
    invaliderOffre(v.data.offreId, [slug]);
    return { ok: true, donnees: { publiee: v.data.publiee } };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] publication de la vitrine non enregistrée (offre ${v.data.offreId})`, erreur);
    return echec(v.data.publiee ? "La vitrine n’a pas été publiée." : "La vitrine n’a pas été remise en brouillon.");
  }
}

// Étape Formules, avant la première formule : l'offre devient une offre de test (mode test de Creem) ou redevient réelle.
const offreDeTestSchema = z.object({ offreId: z.string().min(1).max(64), test: z.boolean() });

export async function reglerOffreDeTest(entree: { offreId: string; test: boolean }): Promise<Resultat<{ test: boolean }>> {
  const v = offreDeTestSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const { slug } = await ecrireOffreDeTest(v.data.offreId, v.data.test);
    invaliderOffre(v.data.offreId, [slug]);
    return { ok: true, donnees: { test: v.data.test } };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] mode test non enregistré (offre ${v.data.offreId})`, erreur);
    return echec("Le mode test n’a pas été enregistré.");
  }
}

// `eteints`, `rallumes` : liens de paiement éteints ou rallumés par le changement ; `avertissement` : enregistré, mais
// les liens n'ont pas pu suivre (Stripe indisponible, clé absente).
export type IssueInscriptions = { eteints: number; rallumes: number; avertissement: string | null };

export async function enregistrerInscriptions(entree: { offreId: string; inscriptions: FormulaireInscriptionsInput }): Promise<Resultat<IssueInscriptions>> {
  const v = enregistrerInscriptionsSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  const { offreId } = v.data;
  let slug: string;
  try {
    ({ slug } = await ecrireInscriptions(offreId, v.data.inscriptions));
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] inscriptions non enregistrées (offre ${offreId})`, erreur);
    return echec("Les inscriptions n’ont pas été enregistrées.");
  }
  // Les liens de paiement suivent : éteints si les inscriptions ferment, rallumés si elles rouvrent.
  const liens = await aligner(offreId, "Inscriptions enregistrées");
  invaliderOffre(offreId, [slug]);
  return { ok: true, donnees: liens };
}

// Formules (lib/offres.ts) : ajouter, retirer, remettre en vente. Une erreur de Stripe (clé absente, sans droit
// d'écriture, Stripe injoignable) revient en message clair sous la formule.
const VENTE_ECHOUEE = { ok: false as const, erreur: "La vente n’a pas pu être mise à jour. Le détail est dans le journal du serveur." };

async function venteStripe<T>(journal: string, id: string, action: () => Promise<T>): Promise<Resultat<T>> {
  try {
    return { ok: true, donnees: await action() };
  } catch (erreur) {
    const message = messageErreurStripe(erreur, `${journal}, ${id}`);
    if (message) return { ok: false, erreur: message };
    console.error(`[offres] ${journal}`, id, erreur);
    return VENTE_ECHOUEE;
  }
}

export async function ajouterFormuleAOffre(entree: FormuleInput): Promise<Resultat<IssueFormule>> {
  const v = formuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  const r = await venteStripe("ajout d'une formule", v.data.offreId, () => ajouterFormule(v.data));
  if (r.ok) invaliderOffre(v.data.offreId);
  return r;
}

// `avertissement` : la formule est retirée de la vente, mais son lien n'a pas pu être désactivé chez Stripe.
export async function retirerFormuleDeLaVente(entree: { formuleId: string }): Promise<Resultat<{ avertissement: string | null }>> {
  const v = retraitFormuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  return venteStripe("retrait d'une formule", v.data.formuleId, async () => {
    const { offreId, avertissement } = await retirerFormule(v.data.formuleId);
    invaliderOffre(offreId);
    return { avertissement };
  });
}

export async function remettreFormuleEnVenteAction(entree: { formuleId: string }): Promise<Resultat<IssueFormule>> {
  const v = remiseEnVenteSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  return venteStripe("remise en vente d'une formule", v.data.formuleId, async () => {
    const { offreId, ...issue } = await remettreFormuleEnVente(v.data.formuleId);
    invaliderOffre(offreId);
    return issue;
  });
}

// « Réaligner » (page de l'offre, quand un lien n'est pas dans l'état voulu chez Stripe) : chaque lien est relu et remis
// en place (formule en vente, inscriptions ouvertes, offre non archivée), comme au tour des inscriptions. Permis sur
// une offre archivée : seuls les liens changent.
export type IssueRealignement = { eteints: number; rallumes: number };

export async function realignerLiensAction(entree: { offreId: string }): Promise<Resultat<IssueRealignement>> {
  const v = offreIdSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  const { offreId } = v.data;
  const r = await venteStripe("réalignement des liens", offreId, async () => {
    const { changes } = await synchroniserLiens(offreId);
    return { eteints: changes.filter((c) => !c.actif).length, rallumes: changes.filter((c) => c.actif).length };
  });
  // Même en échec, les liens déjà relus ont pu changer d'état mémorisé.
  invaliderOffre(offreId);
  return r;
}

// « Ajouter un participant » : tous les groupes d'accès de l'offre, reliés à elle (origine MANUEL, « Donné »), un seul e-mail d'accès.
// Un élève déjà inscrit (accès actif venu de l'offre) ne reçoit rien de plus. Il occupe une place : les liens suivent.
export type IssueParticipant = { statut: "cree" | "deja"; email: string; emailEnvoye: boolean; avertissement: string | null };

export async function ajouterParticipant(entree: { offreId: string; participant: ParticipantInput }): Promise<Resultat<IssueParticipant>> {
  const v = ajouterParticipantSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const qui = await admin();
  if (!qui) return REFUS;
  const { offreId, participant } = v.data;
  // Une offre archivée ne prend plus de participant (un achat déjà payé, lui, ouvre toujours ses accès : webhook).
  const etat = await prisma.offre.findUnique({ where: { id: offreId }, select: { archiveeLe: true } });
  if (etat?.archiveeLe) return { ok: false, erreur: OFFRE_ARCHIVEE };
  let issue: Awaited<ReturnType<typeof ouvrirAccesParOffre>>;
  try {
    issue = await ouvrirAccesParOffre({
      email: participant.email,
      nom: participant.nom || undefined,
      offreId,
      origine: "MANUEL",
      reference: `offre:${offreId}:${randomUUID()}`,
      envoyerEmail: participant.inviter,
      seulementSiNouveau: true,
      par: qui.email,
    });
  } catch (erreur) {
    if (erreur instanceof ErreurAcces) {
      return {
        ok: false,
        erreur:
          erreur.code === "offre_sans_tag"
            ? `Cette offre ne donne aucun groupe d’accès${FINE}: choisissez d’abord ses groupes.`
            : "Cette offre n’existe plus. Rechargez la page.",
      };
    }
    console.error(`[offres] participant non ajouté (offre ${offreId}, ${participant.email})`, erreur);
    return echec("L’élève n’a pas été ajouté.");
  }
  const { avertissement } = issue.statut === "cree" ? await aligner(offreId, "Élève ajouté") : { avertissement: null };
  invaliderOffre(offreId);
  return { ok: true, donnees: { statut: issue.statut, email: participant.email, emailEnvoye: issue.emailEnvoye, avertissement } };
}

export async function supprimerOffreAction(entree: { offreId: string }): Promise<Resultat<{ nom: string }>> {
  const v = offreIdSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const { nom, slug } = await supprimerOffre(v.data.offreId);
    invaliderOffre(v.data.offreId, [slug]);
    return { ok: true, donnees: { nom } };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] offre non supprimée (${v.data.offreId})`, erreur);
    return echec("L’offre n’a pas été supprimée.");
  }
}

// Après l'achat : message et bouton de la page de bienvenue et de l'e-mail d'accès d'un achat.
export async function enregistrerApresAchat(entree: { offreId: string; apresAchat: ApresAchatEntree }): Promise<Resultat> {
  const v = enregistrerApresAchatSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const { slug } = await ecrireApresAchat(v.data.offreId, v.data.apresAchat);
    invaliderOffre(v.data.offreId, [slug]);
    return { ok: true, donnees: null };
  } catch (erreur) {
    if (erreur instanceof ErreurVitrine) return refusVitrine(erreur);
    console.error(`[offres] après l'achat non enregistré (offre ${v.data.offreId})`, erreur);
    return echec("Le message après l’achat n’a pas été enregistré.");
  }
}

// Archiver (formules retirées, vitrine dépubliée, puis liens désactivés chez Stripe) ou désarchiver (rien ne revient en
// vente tout seul) une offre. Un lien que Stripe n'a pas laissé éteindre revient en avertissement : l'offre est
// archivée quand même, le tour des inscriptions l'éteint.
export async function archiverOffreAction(entree: { offreId: string; archive: boolean }): Promise<Resultat<{ avertissement: string | null }>> {
  const v = archiverOffreSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  const { offreId, archive } = v.data;
  return venteStripe(archive ? "archivage d'une offre" : "désarchivage d'une offre", offreId, async () => {
    if (archive) {
      const { slug, avertissement } = await archiverOffre(offreId);
      invaliderOffre(offreId, [slug]);
      return { avertissement };
    }
    const { slug } = await desarchiverOffre(offreId);
    invaliderOffre(offreId, [slug]);
    return { avertissement: null };
  });
}
