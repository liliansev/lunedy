import "server-only";
import { prisma } from "@/lib/db";

export type NoteAffichee = { id: string; texte: string | null; secondes: number | null; date: string };

// Notes privées d'un élève sur une leçon, dans l'ordre de la vidéo (les notes sans moment à la fin).
export async function notesDeLecon(userId: string, leconId: string): Promise<NoteAffichee[]> {
  const notes = await prisma.note.findMany({
    where: { userId, leconId },
    orderBy: [{ secondes: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: 300,
    select: { id: true, texte: true, secondes: true, createdAt: true },
  });
  return notes.map((n) => ({ id: n.id, texte: n.texte, secondes: n.secondes, date: n.createdAt.toISOString() }));
}
