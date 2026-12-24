"use server";

import type { z } from "zod";
import { enregistrerAmelioration, supprimerAmelioration } from "@/lib/qualiopi/reclamations";
import { utilisateurReel } from "@/lib/session";
import type { ameliorationSchema } from "@/lib/validations/qualiopi";

// Registre d'amélioration continue (/admin/amelioration, indicateur 32) : créer, modifier, supprimer une action. Logique
// et validation dans lib/qualiopi/reclamations.ts.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
const REFUS = { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." } as const;

export async function ecrireAmelioration(entree: z.input<typeof ameliorationSchema>): Promise<Resultat<{ id: string }>> {
  if ((await utilisateurReel())?.role !== "ADMIN") return REFUS;
  return enregistrerAmelioration(entree);
}

export async function retirerAmelioration(entree: { id: string }): Promise<Resultat> {
  if ((await utilisateurReel())?.role !== "ADMIN") return REFUS;
  return supprimerAmelioration(entree);
}
