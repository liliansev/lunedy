import { z } from "zod";
import { LONGUEUR_MAX, LONGUEUR_MIN } from "@/lib/recherche-bornes";

// Recherche dans les formations : texte saisi, partagé par la page /recherche et l'action serveur. Un composant du
// navigateur prend ses bornes dans lib/recherche-bornes.ts, pas ici (Zod).
export { LONGUEUR_MAX, LONGUEUR_MIN };

export const requeteSchema = z.string().trim().min(LONGUEUR_MIN).max(LONGUEUR_MAX);
export const rechercheSchema = z.object({ q: requeteSchema });
export type RechercheInput = z.infer<typeof rechercheSchema>;

// Lecture du paramètre ?q= de la page : vide, trop court, trop long, ou la requête nettoyée.
export type LectureRequete = { etat: "vide" } | { etat: "courte"; q: string } | { etat: "longue"; q: string } | { etat: "ok"; q: string };

export function lireRequete(brut: string | string[] | undefined): LectureRequete {
  const q = (Array.isArray(brut) ? brut[0] : brut)?.trim() ?? "";
  if (!q) return { etat: "vide" };
  if (q.length < LONGUEUR_MIN) return { etat: "courte", q };
  if (q.length > LONGUEUR_MAX) return { etat: "longue", q };
  return { etat: "ok", q };
}
