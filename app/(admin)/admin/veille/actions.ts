"use server";

import type { z } from "zod";
import { enregistrerVeille, supprimerVeille } from "@/lib/qualiopi/veille";
import { utilisateurReel } from "@/lib/session";
import type { veilleSchema } from "@/lib/validations/qualiopi";

// Journal de veille (/admin/veille, indicateurs 23 à 25) : créer, modifier, supprimer une entrée. Logique et validation
// dans lib/qualiopi/veille.ts.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
const REFUS = { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." } as const;

export async function ecrireVeille(entree: z.input<typeof veilleSchema>): Promise<Resultat<{ id: string; action: boolean }>> {
  const admin = await utilisateurReel();
  if (admin?.role !== "ADMIN") return REFUS;
  return enregistrerVeille(entree, admin.id);
}

export async function retirerVeille(entree: { id: string }): Promise<Resultat> {
  if ((await utilisateurReel())?.role !== "ADMIN") return REFUS;
  return supprimerVeille(entree);
}
