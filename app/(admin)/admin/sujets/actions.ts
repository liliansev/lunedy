"use server";

import { prisma } from "@/lib/db";
import { utilisateurCourant } from "@/lib/session";
import { traiterSuggestionSchema } from "@/lib/validations/reglages";

// Sujets de vidéos proposés par les élèves (page d'aide), traités depuis /admin/sujets (avant le 2026-11-13, une section
// de Réglages).

type Resultat = { ok: true; donnees: null } | { ok: false; erreur: string };

// Marque un sujet traité, ou le remet à traiter (« Annuler » du toast, « Remettre à traiter »).
export async function traiterSuggestion(entree: { id: string; traitee: boolean }): Promise<Resultat> {
  const v = traiterSuggestionSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeur invalide." };
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." };
  try {
    const { count } = await prisma.suggestion.updateMany({ where: { id: v.data.id }, data: { traiteeLe: v.data.traitee ? new Date() : null } });
    if (!count) return { ok: false, erreur: "Ce sujet n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[sujets] sujet ${v.data.id} non ${v.data.traitee ? "marqué traité" : "rouvert"}`, erreur);
    return { ok: false, erreur: "Le sujet n’a pas été mis à jour. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}
