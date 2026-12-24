import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { instantaneDepuisGrille, lireInstantane, SELECTION_GRILLE_SOURCE } from "@/lib/qualiopi/jury/instantane";
import type { InstantaneGrille } from "@/lib/validations/jury";

// Pose l'instantané de la grille sur l'épreuve s'il manque, et le rend. À appeler dans la transaction de la première
// écriture d'un passage (note d'un juré, auto-évaluation du candidat) : la course entre deux premières écritures se règle
// par `updateMany … instantane IS NULL` (une seule pose gagne, l'autre relit la copie gagnante). Lève si l'épreuve
// n'existe pas ou si la copie stockée est illisible : jamais de note posée sur une grille incertaine.
export async function assurerInstantane(tx: Prisma.TransactionClient, epreuveId: string, maintenant: Date = new Date()): Promise<InstantaneGrille> {
  const epreuve = await tx.epreuveCertification.findUnique({
    where: { id: epreuveId },
    select: { instantane: true, grille: { select: SELECTION_GRILLE_SOURCE } },
  });
  if (!epreuve) throw new Error(`[jury] épreuve introuvable (${epreuveId})`);
  if (epreuve.instantane !== null) {
    const lu = lireInstantane(epreuve.instantane);
    if (!lu) throw new Error(`[jury] instantané illisible (${epreuveId})`);
    return lu;
  }

  const copie = instantaneDepuisGrille(epreuve.grille, maintenant);
  await tx.epreuveCertification.updateMany({
    where: { id: epreuveId, instantane: { equals: Prisma.DbNull } },
    data: { instantane: copie, instantaneLe: maintenant },
  });
  // Relecture : la copie posée ici, ou celle d'une écriture concurrente arrivée juste avant
  const relue = await tx.epreuveCertification.findUnique({ where: { id: epreuveId }, select: { instantane: true } });
  const lu = lireInstantane(relue?.instantane);
  if (!lu) throw new Error(`[jury] instantané non posé (${epreuveId})`);
  return lu;
}
