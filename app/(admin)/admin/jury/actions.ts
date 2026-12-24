"use server";

import {
  affecterJuresSchema,
  ajouterPassagesSchema,
  convoquerPassagesSchema,
  convoquerSchema,
  epreuveSchema,
  idSchema,
  inviterJuresSchema,
  modifierPassageSchema,
  retirerJureSchema,
  rouvrirSchema,
  serieSchema,
} from "@/app/(admin)/admin/jury/schemas";
import { dateParis } from "@/lib/heure-paris";
import { type BilanEnvoi, convoquerPassage, convoquerPassages, type IssueEmailJury, inviterJure, inviterJures } from "@/lib/qualiopi/jury/emails";
import * as epreuves from "@/lib/qualiopi/jury/epreuves";
import { rouvrirPassage } from "@/lib/qualiopi/jury/reouverture";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { exigerAdmin } from "@/lib/session";

// Actions de l'onglet « Jury » d'une session et de la vue d'un passage (pack Qualiopi, épreuves de certification) :
// l'admin d'abord (exigerAdmin), l'entrée validée par Zod ensuite (./schemas.ts), le travail dans lib/qualiopi/jury/.
// Une exception est journalisée et rendue en message générique ; la page se relit par router.refresh().

const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
const echec = (quoi: string, erreur: unknown, contexte: string) => {
  console.error(`[jury] ${contexte}`, erreur);
  return { ok: false as const, erreur: `${quoi} Réessayez dans un instant.` };
};

const vide = (v: string) => (v === "" ? null : v);

// ---------- Épreuves ----------

export async function enregistrerEpreuveAction(entree: unknown): Promise<Resultat<{ id: string }>> {
  await exigerAdmin();
  const v = epreuveSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const { id, sessionId, ...d } = v.data;
  const donnees = {
    grilleId: d.grilleId,
    intitule: vide(d.intitule),
    modalite: d.modalite,
    // Le lieu ne vaut que pour le présentiel, le lien pour la visio : l'autre est effacé
    lieu: d.modalite === "PRESENTIEL" ? vide(d.lieu) : null,
    lienVisio: d.modalite === "VISIO" ? vide(d.lienVisio) : null,
    dureePresentationMin: d.dureePresentationMin,
    dureeQuestionsMin: d.dureeQuestionsMin,
  };
  try {
    if (!id) return await epreuves.creerEpreuve(sessionId, donnees);
    const r = await epreuves.modifierEpreuve(id, sessionId, donnees);
    return r.ok ? { ok: true, donnees: { id } } : r;
  } catch (erreur) {
    return echec("L’épreuve n’a pas été enregistrée.", erreur, `épreuve non enregistrée (session ${sessionId})`);
  }
}

export async function contenuEpreuveAction(entree: unknown): Promise<Resultat<Awaited<ReturnType<typeof epreuves.contenuEpreuve>>>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return { ok: true, donnees: await epreuves.contenuEpreuve(v.data.id) };
  } catch (erreur) {
    return echec("Le contenu de l’épreuve n’a pas pu être lu.", erreur, `contenu de l’épreuve ${v.data.id} illisible`);
  }
}

export async function supprimerEpreuveAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await epreuves.supprimerEpreuve(v.data.id);
  } catch (erreur) {
    return echec("L’épreuve n’a pas été supprimée.", erreur, `épreuve ${v.data.id} non supprimée`);
  }
}

// ---------- Passages ----------

export async function ajouterPassagesAction(entree: unknown): Promise<Resultat<{ ajoutes: number; deja: number; abandons: number }>> {
  await exigerAdmin();
  const v = ajouterPassagesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await epreuves.ajouterPassages(v.data.epreuveId);
  } catch (erreur) {
    return echec("Les stagiaires n’ont pas été ajoutés.", erreur, `passages non ajoutés (épreuve ${v.data.epreuveId})`);
  }
}

export async function modifierPassageAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = modifierPassageSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const m = v.data;
  try {
    return await epreuves.modifierPassage(
      m.action === "horaire" ? { action: "horaire", id: m.id, debut: dateParis(m.jour, m.debut), fin: dateParis(m.jour, m.fin) } : m,
    );
  } catch (erreur) {
    return echec("Le passage n’a pas été modifié.", erreur, `passage ${m.id} non modifié (${m.action})`);
  }
}

export async function supprimerPassageAction(entree: unknown): Promise<Resultat<{ notes: number }>> {
  await exigerAdmin();
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await epreuves.supprimerPassage(v.data.id);
  } catch (erreur) {
    return echec("Le passage n’a pas été retiré.", erreur, `passage ${v.data.id} non retiré`);
  }
}

export async function genererPlanningAction(entree: unknown): Promise<Resultat<{ planifies: number }>> {
  await exigerAdmin();
  const v = serieSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const { epreuveId, ...d } = v.data;
  try {
    const r = await epreuves.genererPlanning(epreuveId, d);
    return r.ok ? { ok: true, donnees: { planifies: r.donnees.planifies } } : r;
  } catch (erreur) {
    return echec("Les horaires n’ont pas été générés.", erreur, `planning non généré (épreuve ${epreuveId})`);
  }
}

// ---------- Jurés ----------

export async function affecterJuresAction(entree: unknown): Promise<Resultat<{ passages: number; ajoutes: number; retires: number; signes: number }>> {
  await exigerAdmin();
  const v = affecterJuresSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await epreuves.affecterJures(v.data);
  } catch (erreur) {
    return echec("Les jurés n’ont pas été affectés.", erreur, `jurés non affectés (épreuve ${v.data.epreuveId})`);
  }
}

export async function retirerJureAction(entree: unknown): Promise<Resultat> {
  await exigerAdmin();
  const v = retirerJureSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await epreuves.retirerJure(v.data.passageId, v.data.userId);
  } catch (erreur) {
    return echec("Le juré n’a pas été retiré.", erreur, `juré ${v.data.userId} non retiré (passage ${v.data.passageId})`);
  }
}

// ---------- E-mails ----------

export async function convoquerAction(entree: unknown): Promise<IssueEmailJury> {
  const admin = await exigerAdmin();
  const v = convoquerSchema.safeParse(entree);
  if (!v.success) return { ...premiereErreur(v.error), raison: "inapte" };
  return convoquerPassage(v.data.passageId, admin.email);
}

export async function convoquerPassagesAction(entree: unknown): Promise<Resultat<BilanEnvoi>> {
  const admin = await exigerAdmin();
  const v = convoquerPassagesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return { ok: true, donnees: await convoquerPassages(v.data.epreuveId, v.data.passageIds, admin.email) };
  } catch (erreur) {
    return echec("Les convocations n’ont pas été envoyées.", erreur, `convocations non envoyées (épreuve ${v.data.epreuveId})`);
  }
}

// Un juré (`userId`) : l'issue de son invitation ; sans `userId` : tous les jurés de l'épreuve, et le bilan
export async function inviterJuresAction(entree: unknown): Promise<Resultat<{ issue: IssueEmailJury } | { bilan: BilanEnvoi }>> {
  const admin = await exigerAdmin();
  const v = inviterJuresSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    if (v.data.userId) return { ok: true, donnees: { issue: await inviterJure(v.data.epreuveId, v.data.userId, admin.email) } };
    return { ok: true, donnees: { bilan: await inviterJures(v.data.epreuveId, admin.email) } };
  } catch (erreur) {
    return echec("Les invitations n’ont pas été envoyées.", erreur, `invitations non envoyées (épreuve ${v.data.epreuveId})`);
  }
}

// ---------- Réouverture ----------

export async function rouvrirPassageAction(entree: unknown): Promise<Resultat<{ signaturesEffacees: number }>> {
  const admin = await exigerAdmin();
  const v = rouvrirSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  try {
    return await rouvrirPassage({ passageId: v.data.passageId, motif: v.data.motif, par: admin.email, parId: admin.id });
  } catch (erreur) {
    return echec("La grille n’a pas été rouverte.", erreur, `grille du passage ${v.data.passageId} non rouverte`);
  }
}
