import type { Prisma } from "@/generated/prisma/client";

// Leçons qui comptent dans le total d'une formation : pourcentage, « formation terminée », message et automatisations
// de fin, seuils de progression, attestation de fin, statistiques. Publiées, hors jalon (il se valide seul), hors
// module optionnel. Le total d'un module, lui, compte toutes ses leçons publiées hors jalon : un module optionnel a sa
// propre progression et son jalon. Règle sans base : utilisable côté client.

// Filtre Prisma des leçons comptées, avec en plus les conditions voulues sur leur module (formation, identifiant…).
export function leconsComptees(module: Prisma.ModuleWhereInput = {}): Prisma.LeconWhereInput {
  return { statut: "PUBLIEE", type: { not: "JALON" }, module: { ...module, optionnel: false } };
}

// La même règle sur une leçon déjà lue (programme, page de leçon) : son type et le réglage de son module.
export const compteeDansLaFormation = (l: { type: string; optionnel: boolean }) => l.type !== "JALON" && !l.optionnel;
