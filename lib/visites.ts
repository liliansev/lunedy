import "server-only";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";

// Une ligne par élève et par jour (heure de Paris) : rejouer la visite le même jour ne change rien.
export async function noterVisite(userId: string) {
  const { jour } = partiesParis(new Date());
  await prisma.visiteJour.createMany({ data: [{ userId, jour: new Date(`${jour}T00:00:00Z`) }], skipDuplicates: true });
}
