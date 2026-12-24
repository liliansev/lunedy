"use server";

import { z } from "zod";

import { idsEleves } from "@/lib/eleves";
import {
  archiverEtiquette,
  creerEtiquette,
  ErreurEtiquette,
  poserEtiquettes,
  recolorerEtiquette,
  renommerEtiquette,
  resumeSuppression,
  retirerEtiquettes,
  supprimerEtiquette,
  usageEtiquette,
} from "@/lib/etiquettes";
import { utilisateurCourant } from "@/lib/session";
import { FINE, formaterNombre } from "@/lib/typographie";
import { type BilanAutomatisations, bilanVide, cumulerBilans } from "@/lib/validations/automatisations";
import { SEUIL_MASSE_SILENCIEUSE } from "@/lib/validations/etiquettes";
import { rechercheElevesSchema } from "@/lib/validations/eleves";

// Actions des tags (modèle Etiquette, lib/etiquettes.ts) : page /admin/tags, fiche élève, liste des élèves. Chaque action
// vérifie l'administrateur ; lib/etiquettes.ts valide les entrées (Zod) et lève ErreurEtiquette, rendue ici en message.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };

async function admin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

// Erreur attendue (validation, nom pris, tag disparu) : son message ; toute autre remonte au journal et devient un
// message générique.
async function executer<T>(travail: () => Promise<T>): Promise<Resultat<T>> {
  try {
    return { ok: true, donnees: await travail() };
  } catch (erreur) {
    if (erreur instanceof ErreurEtiquette) return { ok: false, erreur: erreur.message };
    console.error("[tags]", erreur);
    return { ok: false, erreur: "L’enregistrement n’a pas abouti. Réessayez dans un instant." };
  }
}

export async function creerTagAction(entree: { nom: string; couleur?: string }) {
  if (!(await admin())) return REFUS;
  return executer(() => creerEtiquette(entree as Parameters<typeof creerEtiquette>[0]));
}

export async function renommerTagAction(entree: { id: string; nom: string }) {
  if (!(await admin())) return REFUS;
  return executer(() => renommerEtiquette(entree));
}

export async function recolorerTagAction(entree: { id: string; couleur: string }) {
  if (!(await admin())) return REFUS;
  return executer(() => recolorerEtiquette(entree));
}

export async function archiverTagAction(entree: { id: string; archive: boolean }) {
  if (!(await admin())) return REFUS;
  return executer(() => archiverEtiquette(entree));
}

// Ce que la suppression emporterait, lu à l'ouverture de la confirmation.
export async function usageTagAction(entree: { id: string }) {
  if (!(await admin())) return REFUS;
  const id = z.string().min(1).max(40).safeParse(entree?.id);
  if (!id.success) return { ok: false as const, erreur: "Tag inconnu. Rechargez la page." };
  return executer(async () => {
    const usage = await usageEtiquette(id.data);
    if (!usage) throw new ErreurEtiquette("Ce tag n’existe plus. Rechargez la page.");
    return usage;
  });
}

export async function supprimerTagAction(entree: { id: string }) {
  if (!(await admin())) return REFUS;
  return executer(async () => {
    const r = await supprimerEtiquette(entree);
    return { ...r, resume: resumeSuppression(r) };
  });
}

// ---------- Sur les membres ----------

type BilanMembres = { faits: number; automatisations: BilanAutomatisations };

// Fiche élève : un ou plusieurs tags posés sur un élève, automatisations comprises.
export async function poserTagsEleveAction(entree: { userId: string; etiquetteIds: string[] }): Promise<Resultat<BilanMembres>> {
  const qui = await admin();
  if (!qui) return REFUS;
  return executer(() => poserEtiquettes({ etiquetteIds: entree?.etiquetteIds, userIds: [entree?.userId] }, { par: qui.email }));
}

export async function retirerTagEleveAction(entree: { userId: string; etiquetteId: string }): Promise<Resultat<BilanMembres>> {
  const qui = await admin();
  if (!qui) return REFUS;
  return executer(() => retirerEtiquettes({ etiquetteIds: [entree?.etiquetteId], userIds: [entree?.userId] }, { par: qui.email }));
}

// Liste des élèves : un tag posé sur (ou retiré de) tous les élèves de la recherche en cours, toutes pages comprises.
// `attendu` : le nombre confirmé par l'admin ; si la liste a changé entre-temps, rien n'est fait et le nouveau nombre
// est dit. Au-delà de 2 000 élèves, refus : filtrer davantage. Par lots de 10 élèves (écriture et automatisations) : une
// erreur arrête la suite, et la réponse dit combien ont été traités (`traites`) et pourquoi (`arret`). Au-delà de
// SEUIL_MASSE_SILENCIEUSE élèves, les automatisations s'appliquent sans e-mail d'accès (quota Resend).
const surFiltreSchema = z.object({
  recherche: rechercheElevesSchema.omit({ page: true }),
  etiquetteId: z.string().min(1).max(40),
  operation: z.enum(["poser", "retirer"]),
  attendu: z.number().int().min(1),
});
const LOT_MASSE = 10;

export type BilanMasse = BilanMembres & { eleves: number; traites: number; arret: string | null; silencieux: boolean };

export async function tagsSurFiltreAction(entree: z.input<typeof surFiltreSchema>): Promise<Resultat<BilanMasse>> {
  const qui = await admin();
  if (!qui) return REFUS;
  const v = surFiltreSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Demande incomplète. Rechargez la page." };
  const { recherche, etiquetteId, operation, attendu } = v.data;
  const ids = await idsEleves(recherche);
  if (!ids) return { ok: false, erreur: `Plus de ${formaterNombre(2_000)} élèves dans cette liste${FINE}: filtrez-la davantage, puis recommencez.` };
  if (ids.length !== attendu) {
    return {
      ok: false,
      erreur: `La liste compte maintenant ${formaterNombre(ids.length)} élève${ids.length > 1 ? "s" : ""} au lieu de ${formaterNombre(attendu)}. Rechargez la page, puis recommencez.`,
    };
  }
  const silencieux = ids.length > SEUIL_MASSE_SILENCIEUSE;
  const bilan: BilanMasse = { faits: 0, automatisations: bilanVide(), eleves: ids.length, traites: 0, arret: null, silencieux };
  for (let i = 0; i < ids.length; i += LOT_MASSE) {
    const lot = { etiquetteIds: [etiquetteId], userIds: ids.slice(i, i + LOT_MASSE) };
    try {
      const b = operation === "poser" ? await poserEtiquettes(lot, { par: qui.email, silencieux }) : await retirerEtiquettes(lot, { par: qui.email, silencieux });
      bilan.faits += b.faits;
      cumulerBilans(bilan.automatisations, b.automatisations);
      bilan.traites += lot.userIds.length;
    } catch (erreur) {
      // Ce lot n'est pas écrit (une transaction) ; ceux d'avant le sont, avec leurs automatisations.
      console.error("[tags] opération en masse arrêtée", { etiquetteId, operation, traites: bilan.traites }, erreur);
      bilan.arret = erreur instanceof ErreurEtiquette ? erreur.message : "erreur inattendue, détail dans le journal du serveur.";
      break;
    }
  }
  return { ok: true, donnees: bilan };
}
