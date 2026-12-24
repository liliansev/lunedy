// Extrait du code de l'application, recopié du dépôt liliansev/lunedy : seuls les retours à la ligne
// changent. À relire quand ce fichier change.
export const EXTRAIT = {
  fichier: "lib/qualiopi/emargement.ts",
  code: 'return sha256([\n  d.creneauId, d.inscriptionId,\n  d.trace, d.signeLe.toISOString(),\n  d.ip ?? "", d.userAgent ?? "",\n  ...(d.mode === "LIEN"\n    ? ["LIEN"] : [])]);',
} as const;
