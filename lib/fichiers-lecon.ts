import { slugifier } from "@/lib/validations/formation";

// « Joindre un fichier » dans l'éditeur du texte d'une leçon. Le fichier part sur R2 sous lecons/<leçon>/<nom> (même
// rangement que l'import Circle) et se lie en fin de texte, sous « Fichiers joints » : il rejoint ainsi l'onglet
// Ressources de la leçon et la page Ressources de l'élève (lib/ressources.ts). Module neutre (serveur et navigateur).

export const TAILLE_MAX_FICHIER_LECON = 20 * 1024 * 1024;

// Fichiers à télécharger seulement : une image se place dans le texte, pas dans les ressources.
export const TYPES_FICHIER_LECON: Record<string, string> = {
  json: "application/json",
  pdf: "application/pdf",
  zip: "application/zip",
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  txt: "text/plain",
  md: "text/markdown",
  mp3: "audio/mpeg",
};

export const EXTENSIONS_FICHIER_LECON = Object.keys(TYPES_FICHIER_LECON);

// Même règle que la route qui sert les fichiers (app/api/lecons/[leconId]/fichiers/[nom]/route.ts).
export const NOM_FICHIER_LECON = /^[a-z0-9][a-z0-9._-]{0,150}$/i;

export const TITRE_FICHIERS_JOINTS = "## Fichiers joints";

export const lienFichierLecon = (leconId: string, nom: string) => `/api/lecons/${leconId}/fichiers/${nom}`;

// Nom rangé sur R2, tiré du nom d'origine : « 4.8 Démo (v2).JSON » → « 4-8-demo-v2.json ». Null si l'extension n'est pas
// acceptée. Le même fichier renvoyé garde le même nom : il remplace l'ancien, sous le même lien.
export function nomFichierLecon(original: string): { nom: string; extension: string } | null {
  const point = original.lastIndexOf(".");
  if (point <= 0) return null;
  const extension = original.slice(point + 1).toLowerCase();
  if (!TYPES_FICHIER_LECON[extension]) return null;
  const nom = `${slugifier(original.slice(0, point))}.${extension}`;
  return NOM_FICHIER_LECON.test(nom) ? { nom, extension } : null;
}

// Ajoute le lien du fichier à la fin de la section « Fichiers joints » du texte (créée en fin de texte au besoin).
// Un fichier déjà lié n'est pas lié deux fois : renvoyé, il remplace seulement le fichier sur R2.
export function joindreAuTexte(texte: string, leconId: string, nom: string, libelle: string): { texte: string; dejaLie: boolean } {
  const href = lienFichierLecon(leconId, nom);
  if (texte.includes(`](${href})`)) return { texte, dejaLie: true };
  // Crochets et barres obliques inverses échappés : le nom d'origine reste lisible comme texte du lien.
  const ligne = `- [${libelle.replace(/([[\]\\])/g, "\\$1")}](${href})`;
  const lignes = texte.split("\n");
  const titre = lignes.findIndex((l) => l.trim() === TITRE_FICHIERS_JOINTS);
  if (titre === -1) return { texte: [texte.trim(), TITRE_FICHIERS_JOINTS, ligne].filter(Boolean).join("\n\n") + "\n", dejaLie: false };
  // La section s'arrête au titre suivant de même niveau ou plus haut, sinon à la fin du texte.
  const suivant = lignes.findIndex((l, i) => i > titre && /^#{1,2}\s/.test(l));
  const fin = suivant === -1 ? lignes.length : suivant;
  const section = lignes
    .slice(titre + 1, fin)
    .join("\n")
    .trim();
  const morceaux = [
    lignes
      .slice(0, titre + 1)
      .join("\n")
      .trimEnd(),
    section ? `${section}\n${ligne}` : ligne,
    lignes.slice(fin).join("\n").trim(),
  ];
  return { texte: morceaux.filter(Boolean).join("\n\n") + "\n", dejaLie: false };
}
