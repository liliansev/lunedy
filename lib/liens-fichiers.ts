// Liens vers les fichiers joints d'une leçon (`/api/lecons/<leçon>/fichiers/<nom>`, rangés sur R2 sous
// `lecons/<leçon>/<nom>`). À la copie d'une formation, chaque leçon copiée reçoit ses propres fichiers : ses liens sont
// réécrits vers son nouvel identifiant, partout où ils apparaissent (texte Markdown, corrigé type, explications d'un quiz,
// étapes…). Module neutre (ni serveur ni navigateur), testable seul.

const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const motif = (leconId: string) => new RegExp(`/api/lecons/${echapper(leconId)}/`, "g");

// Le texte ou les données (JSON) contiennent-ils un lien vers un fichier de cette leçon ?
export function lieFichiers(valeur: unknown, leconId: string): boolean {
  if (valeur === null || valeur === undefined) return false;
  return motif(leconId).test(typeof valeur === "string" ? valeur : JSON.stringify(valeur));
}

// Réécrit les liens `/api/lecons/<ancien>/` en `/api/lecons/<nouveau>/`, dans une chaîne ou dans toutes les chaînes d'une
// valeur JSON (objets et tableaux parcourus, clés intactes).
export function reecrireLiensFichiers<T>(valeur: T, ancien: string, nouveau: string): T {
  const remplacer = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(motif(ancien), `/api/lecons/${nouveau}/`);
    if (Array.isArray(v)) return v.map(remplacer);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remplacer(x)]));
    return v;
  };
  return remplacer(valeur) as T;
}
