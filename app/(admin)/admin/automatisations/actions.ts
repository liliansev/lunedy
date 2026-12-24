"use server";

import { revalidatePath } from "next/cache";
import { apercuEmailAutomatisation } from "@/lib/actions-automatisations";
import {
  activerAutomatisation,
  ajouterEtape,
  creerBrouillon,
  dupliquerAutomatisation,
  enregistrerDisposition,
  enregistrerObjectif,
  ErreurAutomatisation,
  essayerWebhook,
  executionsWorkflow,
  modifierDeclencheur,
  modifierEtape,
  regenererSecretWebhook,
  renommerAutomatisation,
  supprimerAutomatisation,
  supprimerEtape,
} from "@/lib/automatisations-admin";
import { utilisateurCourant } from "@/lib/session";
import {
  type AjouterEtapeInput,
  apercuEmailSchema,
  type CreerAutomatisationInput,
  type DeclencheurInput,
  type EnregistrerDispositionInput,
  type FiltreExecutions,
  type ModifierEtapeInput,
  type ObjectifInput,
} from "@/lib/validations/automatisations";

// Actions de /admin/automatisations (liste) et de la toile /admin/automatisations/<id>. lib/automatisations-admin.ts
// valide (Zod), vérifie en base et lève ErreurAutomatisation, rendue ici en message placé sous le champ en cause. Chaque
// écriture revalide la liste et la toile : l'écran relit le workflow (résumés, ce qui manque) après chaque enregistrement.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string; champ?: string | null };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };

async function estAdmin() {
  return (await utilisateurCourant())?.role === "ADMIN";
}

async function executer<T>(travail: () => Promise<T>, id?: string): Promise<Resultat<T>> {
  try {
    const donnees = await travail();
    revalidatePath("/admin/automatisations");
    if (id) revalidatePath(`/admin/automatisations/${id}`);
    return { ok: true, donnees };
  } catch (erreur) {
    if (erreur instanceof ErreurAutomatisation) return { ok: false, erreur: erreur.message, champ: erreur.champ };
    console.error("[automatisations]", erreur);
    return { ok: false, erreur: "L’enregistrement n’a pas abouti. Réessayez dans un instant." };
  }
}

// « Nouvelle automatisation » : un brouillon inactif et nommé, à ouvrir sur la toile (`/admin/automatisations/<id>`).
export async function creerBrouillonAction(entree: CreerAutomatisationInput) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => creerBrouillon(entree));
}

// « Dupliquer » : une copie inactive (déclencheur, audience, étapes), à ouvrir sur la toile.
export async function dupliquerAutomatisationAction(entree: { id: string }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => dupliquerAutomatisation(entree));
}

export async function renommerAutomatisationAction(entree: { id: string; nom: string | null }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => renommerAutomatisation(entree), entree.id);
}

// Toile : blocs déplacés à la main (ou « Ranger automatiquement », décalages vides). Pas de revalidation : la toile garde
// sa propre disposition, et rien d'autre ne la lit.
export async function enregistrerDispositionAction(
  entree: EnregistrerDispositionInput,
): Promise<Resultat<{ decalages: Record<string, { dx: number; dy: number }> }>> {
  if (!(await estAdmin())) return REFUS;
  try {
    return { ok: true, donnees: await enregistrerDisposition(entree) };
  } catch (erreur) {
    if (erreur instanceof ErreurAutomatisation) return { ok: false, erreur: erreur.message, champ: erreur.champ };
    console.error("[automatisations]", erreur);
    return { ok: false, erreur: "La place des blocs n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

// Bloc « Déclencheur » : déclencheur, source, délai, audience
export async function modifierDeclencheurAction(entree: DeclencheurInput) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => modifierDeclencheur(entree), entree.id);
}

// Objectif de l'automatisation (panneau du déclencheur) : une condition, ou rien (`actif: false`)
export async function enregistrerObjectifAction(entree: ObjectifInput) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => enregistrerObjectif(entree), entree.automatisationId);
}

export async function activerAutomatisationAction(entree: { id: string; active: boolean }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => activerAutomatisation(entree), entree.id);
}

export async function supprimerAutomatisationAction(entree: { id: string }) {
  if (!(await estAdmin())) return REFUS;
  // Pas de revalidation de la toile du workflow supprimé (elle répondrait « introuvable » pendant la redirection)
  return executer(() => supprimerAutomatisation(entree));
}

// Étape insérée à sa place (« + » d'un trait ou d'une fin de branche) ; rend son identifiant, pour ouvrir son panneau.
export async function ajouterEtapeAction(entree: AjouterEtapeInput) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => ajouterEtape(entree), entree.automatisationId);
}

// Réglages d'une étape (panneau) ; `secret` : créé en passant à « appeler une URL », rendu une seule fois.
export async function modifierEtapeAction(entree: ModifierEtapeInput & { automatisationId: string }) {
  if (!(await estAdmin())) return REFUS;
  const { automatisationId, ...etape } = entree;
  return executer(() => modifierEtape(etape as ModifierEtapeInput), automatisationId);
}

// Une condition emporte ses deux branches ; rend le nombre d'étapes supprimées.
export async function supprimerEtapeAction(entree: { id: string; automatisationId: string }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => supprimerEtape({ id: entree.id }), entree.automatisationId);
}

// Nouveau secret de signature d'une étape « appeler une URL », rendu une seule fois.
export async function regenererSecretAction(entree: { id: string; automatisationId: string }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => regenererSecretWebhook({ id: entree.id }), entree.automatisationId);
}

// « Envoyer un essai » : appel de l'URL de l'étape avec un faux membre ; rend le code, la durée et l'erreur éventuelle.
export async function essayerWebhookAction(entree: { id: string; automatisationId: string }) {
  if (!(await estAdmin())) return REFUS;
  return executer(() => essayerWebhook({ id: entree.id }), entree.automatisationId);
}

// Onglet « Exécutions », page par page, filtré par statut
export async function executionsAction(entree: { id: string; page?: number; statut?: FiltreExecutions }) {
  if (!(await estAdmin())) return REFUS;
  try {
    return { ok: true as const, donnees: await executionsWorkflow(entree) };
  } catch (erreur) {
    if (erreur instanceof ErreurAutomatisation) return { ok: false as const, erreur: erreur.message };
    console.error("[automatisations] exécutions illisibles", erreur);
    return { ok: false as const, erreur: "Les exécutions n’ont pas pu être lues. Réessayez dans un instant." };
  }
}

// Aperçu de l'e-mail écrit dans le panneau : le rendu réel (gabarit du projet), avec un prénom d'exemple.
export async function apercuEmailAction(entree: { objet: string; message: string }) {
  if (!(await estAdmin())) return REFUS;
  const v = apercuEmailSchema.safeParse(entree);
  if (!v.success) return { ok: false as const, erreur: "Texte trop long pour l’aperçu." };
  const { sujet, html } = apercuEmailAutomatisation(v.data.objet, v.data.message);
  return { ok: true as const, donnees: { sujet, html } };
}
