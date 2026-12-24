import "server-only";
import { prisma } from "@/lib/db";
import type { RoleDocument } from "@/lib/qualiopi/jury/types";
import { estRoleJure, type UtilisateurReel } from "@/lib/session";

// Qui voit quoi d'un passage d'épreuve. Toujours sur l'utilisateur réel (utilisateurReel, exigerJure), jamais sur
// utilisateurCourant, qui ramène un juré à ELEVE.
// - ADMIN : tout dans l'administration ; dans /jury, seulement ses passages de juré.
// - FORMATEUR, JURY : seulement les passages où une ligne PassageJure le désigne (nom du candidat, session, grille,
//   auto-évaluation ; jamais e-mail, financement ni besoins d'adaptation : à ne pas sélectionner).
// - Le candidat : son passage, et ses notes seulement une fois la grille gelée (filtré par les lectures de l'espace stagiaire).

// Juré désigné de ce passage ? Rôle ADMIN, FORMATEUR ou JURY, et ligne PassageJure à son nom.
export async function passagePourJure(u: Pick<UtilisateurReel, "id" | "role">, passageId: string): Promise<boolean> {
  if (!estRoleJure(u.role)) return false;
  return (await prisma.passageJure.count({ where: { passageId, userId: u.id } })) > 0;
}

// Passage dont l'inscription appartient à cet utilisateur, ou null
export async function passagePourCandidat(userId: string, passageId: string): Promise<{ inscriptionId: string } | null> {
  return prisma.passageEpreuve.findFirst({ where: { id: passageId, inscription: { userId } }, select: { inscriptionId: true } });
}

// À quel titre cet utilisateur demande-t-il la grille de ce passage (PDF, vue) ? L'admin d'abord, puis le juré désigné,
// puis le candidat ; null si rien ne l'y autorise ou si le passage n'existe pas. L'appelant applique ensuite la règle de
// son rôle (le candidat ne voit qu'une grille gelée).
export async function rolePourDocument(u: Pick<UtilisateurReel, "id" | "role">, passageId: string): Promise<RoleDocument | null> {
  if (u.role === "ADMIN") return (await prisma.passageEpreuve.count({ where: { id: passageId } })) > 0 ? "admin" : null;
  if (await passagePourJure(u, passageId)) return "jure";
  return (await passagePourCandidat(u.id, passageId)) ? "candidat" : null;
}
