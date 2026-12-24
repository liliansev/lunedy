// Bornes et petites règles d'une leçon que le navigateur utilise lui aussi, à part de `lib/validations/*` : ce fichier
// n'importe pas Zod, que la page d'une leçon n'a pas à charger. Les schémas du serveur reprennent ces mêmes valeurs.

// Ateliers

export const TAILLE_MAX_DEPOT = 20 * 1024 * 1024;
// Formats acceptés et type enregistré, déduit de l'extension (jamais de celui annoncé par le navigateur).
export const TYPES_DEPOT: Record<string, string> = {
  json: "application/json",
  zip: "application/zip",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  md: "text/plain",
  csv: "text/csv",
  js: "text/plain",
  ts: "text/plain",
  py: "text/plain",
  xml: "text/plain",
  yaml: "text/plain",
  yml: "text/plain",
};
export const EXTENSIONS_DEPOT = Object.keys(TYPES_DEPOT);

// Questions sous une leçon

export const MAX_COMMENTAIRE = 4000;

const echapperRegex = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Motif d'une mention : « @Prénom Nom » qui ne colle ni à une lettre ni à un chiffre avant ou après
// (« @Paul » ne trouve pas « @Paulette »). Les noms les plus longs passent d'abord : « @Marie Dupont »
// ne mentionne pas aussi « Marie ».
export function motifMentions(noms: string[]) {
  const tries = [...new Set(noms.filter((n) => n && n.length <= 120))].sort((a, b) => b.length - a.length);
  if (!tries.length) return null;
  return `(?<![\\p{L}\\p{N}])@(?:${tries.map(echapperRegex).join("|")})(?![\\p{L}\\p{N}])`;
}

// Captures d'écran jointes aux questions

export const MAX_IMAGES_PAR_MESSAGE = 3;
export const TAILLE_MAX_IMAGE = 5 * 1024 * 1024;

export const TYPES_IMAGE = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export type TypeImage = (typeof TYPES_IMAGE)[number];
export const FORMATS_IMAGE = "PNG, JPEG, WebP ou GIF";

export const commencePar = (octets: Uint8Array, signature: number[], decalage = 0) => signature.every((o, i) => octets[decalage + i] === o);
export const ascii = (texte: string) => [...texte].map((c) => c.charCodeAt(0));

// Type réel d'une image, lu dans ses premiers octets (jamais le type annoncé par le navigateur ni l'extension).
export function typeDeLImage(octets: Uint8Array): TypeImage | null {
  if (commencePar(octets, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (commencePar(octets, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (commencePar(octets, ascii("GIF87a")) || commencePar(octets, ascii("GIF89a"))) return "image/gif";
  if (commencePar(octets, ascii("RIFF")) && commencePar(octets, ascii("WEBP"), 8)) return "image/webp";
  return null;
}

// Vidéo et quiz

// Rang du chapitre qui contient l'instant donné (-1 avant le premier, ou sans chapitres).
export function indexChapitre(chapitres: readonly { debut: number }[], secondes: number) {
  let rang = -1;
  for (let i = 0; i < chapitres.length; i++) {
    if (chapitres[i]!.debut <= secondes) rang = i;
    else break;
  }
  return rang;
}

// Seuil de réussite d'un quiz, en pourcentage de bonnes réponses.
export const SEUIL_QUIZ = 70;
