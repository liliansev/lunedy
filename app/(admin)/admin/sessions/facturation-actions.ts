"use server";

import * as facturation from "@/lib/facturation";
import { exigerAdmin } from "@/lib/session";
import { creerBrouillonSchema, oublierSchema, sessionFactureeSchema } from "@/lib/validations/facturation";

// Onglet Facturation d'une session : l'admin d'abord, l'entrée par Zod, le reste dans lib/facturation. La page se relit
// par router.refresh().

const INVALIDE = { ok: false as const, erreur: "Demande invalide. Rechargez la page." };

export async function creerBrouillon(entree: unknown) {
  await exigerAdmin();
  const v = creerBrouillonSchema.safeParse(entree);
  return v.success ? facturation.creerBrouillon(v.data.sessionId, v.data.payeur, v.data.totalCentimes) : INVALIDE;
}

export async function actualiserFactures(entree: unknown) {
  await exigerAdmin();
  const v = sessionFactureeSchema.safeParse(entree);
  return v.success ? facturation.actualiserFactures(v.data.sessionId) : INVALIDE;
}

export async function oublierFacture(entree: unknown) {
  await exigerAdmin();
  const v = oublierSchema.safeParse(entree);
  return v.success ? facturation.oublierFacture(v.data.factureId) : INVALIDE;
}
