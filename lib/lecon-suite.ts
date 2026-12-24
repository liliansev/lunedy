import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { competencesDe } from "@/lib/validations/jalon";

// Ce que la page de leçon montre de la suite du parcours : compétences des jalons (bas du programme, célébration de fin
// de module) et préférence d'enchaînement (« Mon compte »).

// Compétences des jalons donnés (leçons du programme que l'élève voit), par identifiant de leçon ; un jalon sans
// compétence n'y figure pas. Seuls les jalons du programme passent au navigateur, jamais ceux d'un brouillon caché.
export async function competencesDesJalons(ids: string[]): Promise<Record<string, string[]>> {
  if (!ids.length) return {};
  const jalons = await prisma.lecon.findMany({ where: { id: { in: ids }, type: "JALON" }, select: { id: true, donnees: true } });
  const lues: Record<string, string[]> = {};
  for (const j of jalons) {
    const competences = competencesDe(j.donnees);
    if (competences.length) lues[j.id] = competences;
  }
  return lues;
}

// Préférence « Mon compte » : en fin de vidéo, la leçon suivante se lance seule après un compte à rebours (vrai par
// défaut, comme le champ User.enchainementAuto).
export async function enchainementAuto(userId: string) {
  const utilisateur = await prisma.user.findUnique({ where: { id: userId }, select: { enchainementAuto: true } });
  return utilisateur?.enchainementAuto ?? true;
}

// Paramètre d'adresse `?t=<secondes>` d'une leçon vidéo (résultat de recherche sur un chapitre, lien partagé) : position
// de départ du lecteur, prioritaire sur la reprise enregistrée. Entier positif, borné à la durée de la vidéo (une
// seconde avant la fin, pour ne pas ouvrir sur l'écran de fin) ; une valeur illisible est ignorée. Ce n'est qu'un point
// de départ : la reprise enregistrée ne change qu'une fois que l'élève a lu ou déplacé le curseur, et arriver au-delà de
// 90 % ne termine pas la leçon (components/lecon/lecteur-video.tsx).
export const PARAMETRE_TEMPS = "t";
const tempsSchema = z.coerce.number().int().min(0).max(24 * 3600);
export function tempsDemande(valeur: string | string[] | undefined, dureeSecondes: number | null): number | null {
  const brut = Array.isArray(valeur) ? valeur[0] : valeur;
  if (!brut?.trim()) return null;
  const lu = tempsSchema.safeParse(brut);
  if (!lu.success) return null;
  return dureeSecondes ? Math.min(lu.data, Math.max(0, dureeSecondes - 1)) : lu.data;
}
