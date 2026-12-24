import { z } from "zod";

// Tri de la liste des élèves, dans l'adresse (`?tri=`, partageable) : à part de lib/validations/eleves.ts, que les
// filtres partagés lisent tels quels. Sans paramètre, les derniers inscrits d'abord. Chaque colonne triable part du sens
// le plus utile (la plus récente activité, la plus forte progression, A à Z) ; un second clic inverse (`-asc` ou `-desc`).
// Partagé entre serveur et navigateur (en-têtes de colonne, recherche, pagination).
export const TRIS_ELEVES = [
  "inscrit",
  "inscrit-asc",
  "activite",
  "activite-asc",
  "progression",
  "progression-asc",
  "nom",
  "nom-desc",
] as const;
export type TriEleves = (typeof TRIS_ELEVES)[number];
export const TRI_PAR_DEFAUT: TriEleves = "inscrit";

export const triElevesSchema = z.enum(TRIS_ELEVES).catch(TRI_PAR_DEFAUT);

export type ColonneTriable = "inscrit" | "activite" | "progression" | "nom";

// Sens actuel d'une colonne (pour aria-sort et la flèche), null si la liste n'est pas triée par elle.
export function sensDe(tri: TriEleves, colonne: ColonneTriable): "ascending" | "descending" | null {
  const [col, sens] = tri.split("-") as [ColonneTriable, string | undefined];
  if (col !== colonne) return null;
  // « nom » monte (A à Z) par défaut ; les autres descendent.
  if (colonne === "nom") return sens === "desc" ? "descending" : "ascending";
  return sens === "asc" ? "ascending" : "descending";
}

// Tri obtenu en cliquant l'en-tête d'une colonne : son sens par défaut, ou l'inverse si elle trie déjà dans ce sens.
export function triSuivant(tri: TriEleves, colonne: ColonneTriable): TriEleves {
  const sens = sensDe(tri, colonne);
  if (colonne === "nom") return sens === "ascending" ? "nom-desc" : "nom";
  return sens === "descending" ? (`${colonne}-asc` as TriEleves) : colonne;
}

// Ajoute le tri à une adresse de la liste (adresseEleves) ; le tri par défaut reste hors de l'adresse.
export function avecTri(adresse: string, tri: TriEleves) {
  if (tri === TRI_PAR_DEFAUT) return adresse;
  return `${adresse}${adresse.includes("?") ? "&" : "?"}tri=${tri}`;
}
