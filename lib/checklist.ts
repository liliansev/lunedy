import "server-only";
import { prisma } from "@/lib/db";
import { donneesChecklistSchema, etatChecklistSchema, type DonneesChecklist } from "@/lib/validations/checklist";

export async function checklistDeLecon(leconId: string): Promise<DonneesChecklist | null> {
  const lecon = await prisma.lecon.findUnique({ where: { id: leconId }, select: { type: true, donnees: true } });
  if (lecon?.type !== "CHECKLIST") return null;
  const lu = donneesChecklistSchema.safeParse(lecon.donnees);
  return lu.success ? lu.data : null;
}

export async function cochesDeLEleve(userId: string, leconId: string) {
  const progression = await prisma.progression.findUnique({ where: { userId_leconId: { userId, leconId } }, select: { etat: true } });
  const lu = etatChecklistSchema.safeParse(progression?.etat);
  return lu.success ? lu.data.coches : [];
}
