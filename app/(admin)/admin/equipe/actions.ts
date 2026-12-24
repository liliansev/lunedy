"use server";

import { z } from "zod";
import { ajouterMembre, type RoleEquipe, renvoyerInvitation, retirerMembre } from "@/lib/equipe";
import { ajouterEvaluation, enregistrerProfil, supprimerEvaluation } from "@/lib/qualiopi/intervenants";
import { ecrireAction, enregistrerStatut, supprimerAction } from "@/lib/qualiopi/developpement";
import { exigerAdmin } from "@/lib/session";
import { EMAIL, FINE } from "@/lib/typographie";
import { ajouterMembreSchema, idEquipeSchema } from "@/components/admin/equipe/schemas";

// Actions de la page Équipe : l'admin d'abord (exigerAdmin), l'entrée validée par Zod ensuite, les écritures dans
// lib/equipe.ts. La page se relit par router.refresh(). Formateurs et jurés (épreuves de certification) passent par les
// mêmes actions, le rôle dans l'entrée.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const premiereErreur = (e: z.ZodError) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
const ECHEC = { ok: false as const, erreur: "L’enregistrement n’a pas abouti. Réessayez dans un instant." };

export async function ajouterMembreAction(entree: unknown): Promise<Resultat<Awaited<ReturnType<typeof ajouterMembre>>>> {
  const admin = await exigerAdmin();
  const v = ajouterMembreSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return { ok: true, donnees: await ajouterMembre({ ...v.data, par: admin.email }) };
  } catch (erreur) {
    console.error(`[equipe] ${v.data.role === "JURY" ? "juré" : "formateur"} non ajouté (${v.data.email})`, erreur);
    return ECHEC;
  }
}

export async function renvoyerInvitationAction(entree: unknown): Promise<Resultat<{ email: string }>> {
  await exigerAdmin();
  const v = idEquipeSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await renvoyerInvitation(v.data.id);
    if (!r) return { ok: false, erreur: "Ce compte ne fait plus partie de l’équipe. Rechargez la page." };
    if (r.invitation === "fictive") return { ok: false, erreur: `Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} ne part.` };
    return r.invitation === "envoyee"
      ? { ok: true, donnees: { email: r.email } }
      : { ok: false, erreur: "Le lien n’est pas parti. Réessayez dans un instant." };
  } catch (erreur) {
    console.error(`[equipe] invitation non renvoyée (${v.data.id})`, erreur);
    return ECHEC;
  }
}

// Retire le rôle de formateur ou de juré : le compte redevient élève (lib/equipe.ts, retirerMembre)
export async function retirerMembreAction(
  entree: unknown,
): Promise<Resultat<{ nom: string; role: RoleEquipe; sessions: number; passagesRetires: number; passagesGardes: number }>> {
  const admin = await exigerAdmin();
  const v = idEquipeSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    const r = await retirerMembre({ id: v.data.id, par: admin.email, parId: admin.id });
    if (r.statut === "retire")
      return { ok: true, donnees: { nom: r.nom, role: r.role, sessions: r.sessions, passagesRetires: r.passagesRetires, passagesGardes: r.passagesGardes } };
    const erreurs = {
      soi: "Vous ne pouvez pas retirer votre propre rôle.",
      admin: "Un administrateur ne se modifie pas depuis cette page.",
      deja_eleve: "Ce compte ne fait déjà plus partie de l’équipe. Rechargez la page.",
      absent: "Ce compte n’existe plus. Rechargez la page.",
    } as const;
    return { ok: false, erreur: erreurs[r.statut] };
  } catch (erreur) {
    console.error(`[equipe] rôle non retiré (${v.data.id})`, erreur);
    return ECHEC;
  }
}

// Fiche d'un intervenant (/admin/equipe/[id], indicateur 21) : profil de compétences et points d'évaluation. Validation
// et écritures dans lib/qualiopi/intervenants.ts.

export async function enregistrerProfilAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  return enregistrerProfil(entree);
}

export async function ajouterEvaluationAction(entree: unknown): Promise<Resultat<{ id: string }>> {
  const admin = await exigerAdmin();
  return ajouterEvaluation(entree, admin.email);
}

export async function supprimerEvaluationAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  return supprimerEvaluation(entree);
}

// Développement des compétences (indicateur 22) : statut dans l'organisme et actions datées. Validation et écritures dans
// lib/qualiopi/developpement.ts.

export async function enregistrerStatutAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  return enregistrerStatut(entree);
}

export async function ecrireActionDeveloppement(entree: unknown): Promise<Resultat<{ id: string }>> {
  const admin = await exigerAdmin();
  return ecrireAction(entree, admin.email);
}

export async function supprimerActionDeveloppement(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  return supprimerAction(entree);
}
