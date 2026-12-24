// CSV pour tableur français (même convention que le relevé d'assiduité de lib/fiche-eleve.ts) : UTF-8 avec BOM,
// séparateur « ; », fins de ligne CRLF ; une cellule qui commencerait par = + - @ est préfixée d'une apostrophe, pour
// qu'un tableur ne l'exécute pas.

export type Cellule = string | number | null | undefined;

function cellule(valeur: Cellule) {
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "number") return String(valeur).replace(".", ",");
  let texte = valeur.replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t]/.test(texte)) texte = `'${texte}`;
  return /[;"\n]/.test(texte) || texte !== texte.trim() ? `"${texte.replace(/"/g, '""')}"` : texte;
}

export function csv(entete: string[], lignes: Cellule[][]) {
  return `﻿${[entete, ...lignes].map((l) => l.map(cellule).join(";")).join("\r\n")}\r\n`;
}
