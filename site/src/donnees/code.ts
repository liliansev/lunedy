// Extraits du code de l'application, recopiés du dépôt liliansev/lunedy : seuls les retours à la ligne
// changent. À relire quand ces fichiers changent.
export const EXTRAITS = [
  {
    phrase: "La signature ouvre 15 minutes avant le créneau et ferme 30 minutes après",
    fichier: "lib/qualiopi/emargement.ts",
    code: "const AVANCE_MS = 15 * 60_000;\nconst MARGE_FIN_MS = 30 * 60_000;",
  },
  {
    phrase: "Chaque signature reçoit une empreinte : si quelqu'un la retouche, cela se voit",
    fichier: "lib/qualiopi/emargement.ts",
    code: 'createHash("sha256").update([\n  d.creneauId, d.inscriptionId,\n  d.trace, d.signeLe.toISOString(),\n  d.ip ?? "", d.userAgent ?? "",\n].join("|"))',
  },
  {
    phrase: "Une compétence se valide à la moitié des points, plus un",
    fichier: "lib/qualiopi/jury/calcul.ts",
    code: "export const seuilParDefaut =\n  (nbCriteres: number): number =>\n    nbCriteres + 1;",
  },
] as const;
