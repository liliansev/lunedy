"use server";

import { type BilanTraitement, creerReclamationAdmin, type TraiterEntree, traiterReclamation } from "@/lib/qualiopi/reclamations";
import { utilisateurReel } from "@/lib/session";
import type { reclamationAdminSchema } from "@/lib/validations/qualiopi";
import type { z } from "zod";

// Réclamations côté équipe (/admin/reclamations) : noter celle d'un tiers, répondre et changer de statut. La logique et
// la validation (Zod en première ligne) sont dans lib/qualiopi/reclamations.ts.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
const REFUS = { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." } as const;

export async function noterReclamation(entree: z.input<typeof reclamationAdminSchema>): Promise<Resultat<{ id: string }>> {
  const admin = await utilisateurReel();
  if (admin?.role !== "ADMIN") return REFUS;
  return creerReclamationAdmin(entree);
}

export async function repondreReclamation(entree: TraiterEntree): Promise<Resultat<BilanTraitement>> {
  const admin = await utilisateurReel();
  if (admin?.role !== "ADMIN") return REFUS;
  return traiterReclamation(entree, admin);
}
