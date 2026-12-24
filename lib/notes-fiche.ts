import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ajouterNoteSchema, type AjouterNoteInput, noteIdSchema, type NoteSupprimee, retablirNoteSchema } from "@/lib/validations/notes-fiche";

// Notes internes de la fiche élève (modèle NoteFiche), visibles de l'équipe seulement : écrites à la main depuis la fiche,
// ou par l'étape « écrire une note sur la fiche » d'une automatisation (lib/automatisations.ts, {{prenom}} remplacé,
// origine gardée). Supprimer une note la rend, pour qu'« Annuler » la rétablisse telle qu'elle était.

export class ErreurNote extends Error {}
export const NOTES_LUES = 50;

export async function notesDeLEleve(userId: string) {
  const notes = await prisma.noteFiche.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: NOTES_LUES,
    select: { id: true, texte: true, createdAt: true, origine: true, automatisationId: true, auteur: { select: { name: true } } },
  });
  return notes.map((n) => ({
    id: n.id,
    texte: n.texte,
    date: n.createdAt.toISOString(),
    auteur: n.auteur?.name ?? null,
    origine: n.origine,
    automatisationId: n.automatisationId,
  }));
}
export type NoteDeFiche = Awaited<ReturnType<typeof notesDeLEleve>>[number];

export async function ajouterNote(entree: AjouterNoteInput, auteurId: string) {
  const v = ajouterNoteSchema.safeParse(entree);
  if (!v.success) throw new ErreurNote(v.error.issues[0]?.message ?? "Note invalide.");
  if (!(await prisma.user.count({ where: { id: v.data.userId } }))) throw new ErreurNote("Cet élève n’existe plus. Rechargez la page.");
  return prisma.noteFiche.create({ data: { userId: v.data.userId, texte: v.data.texte, auteurId }, select: { id: true } });
}

export async function supprimerNote(entree: { id: string }): Promise<NoteSupprimee> {
  const v = noteIdSchema.safeParse(entree);
  if (!v.success) throw new ErreurNote("Note introuvable.");
  try {
    const n = await prisma.noteFiche.delete({ where: { id: v.data.id } });
    return { ...n, createdAt: n.createdAt.toISOString() };
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025") throw new ErreurNote("Cette note a déjà été supprimée. Rechargez la page.");
    throw erreur;
  }
}

// Rétablit une note supprimée (même identifiant, même date) ; l'automatisation ou l'étape disparues entre-temps sont
// oubliées, l'origine écrite reste.
export async function retablirNote(entree: NoteSupprimee) {
  const v = retablirNoteSchema.safeParse(entree);
  if (!v.success) throw new ErreurNote("Note impossible à rétablir.");
  const n = v.data;
  const [automatisation, etape, auteur] = await Promise.all([
    n.automatisationId ? prisma.automatisation.count({ where: { id: n.automatisationId } }) : 0,
    n.etapeId ? prisma.etapeAutomatisation.count({ where: { id: n.etapeId } }) : 0,
    n.auteurId ? prisma.user.count({ where: { id: n.auteurId } }) : 0,
  ]);
  await prisma.noteFiche.createMany({
    data: [
      {
        id: n.id,
        userId: n.userId,
        texte: n.texte,
        auteurId: auteur ? n.auteurId : null,
        automatisationId: automatisation ? n.automatisationId : null,
        etapeId: etape ? n.etapeId : null,
        origine: n.origine,
        cle: n.cle,
        createdAt: new Date(n.createdAt),
      },
    ],
    skipDuplicates: true,
  });
  return { id: n.id };
}
