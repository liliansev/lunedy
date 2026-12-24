import "server-only";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";

// Une ligne par élève et par jour (heure de Paris), et une par formation ouverte ce jour-là (inscrits actifs,
// lib/inscrits-actifs.ts) : rejouer la visite le même jour ne change rien.
export async function noterVisite(userId: string, formationId: string) {
  const jour = new Date(`${partiesParis(new Date()).jour}T00:00:00Z`);
  await Promise.all([
    prisma.visiteJour.createMany({ data: [{ userId, jour }], skipDuplicates: true }),
    prisma.visiteFormation.createMany({ data: [{ userId, formationId, jour }], skipDuplicates: true }),
  ]);
}
