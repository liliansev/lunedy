// Extraits du code de l'application, recopiés du dépôt liliansev/lunedy : seuls les retours à la ligne
// changent. À relire quand ces fichiers changent.
export const EXTRAITS = [
  {
    phrase: "Sans réglage de votre part, la signature ouvre 15 minutes avant le créneau et ferme 30 minutes après",
    fichier: "lib/qualiopi/emargement-regles.ts",
    code: "export const FENETRE_DEFAUT:\n  FenetreEmargement = {\n    avance: 15, marge: 30 };",
  },
  {
    phrase: "Chaque signature reçoit une empreinte : si quelqu'un la retouche, cela se voit",
    fichier: "lib/qualiopi/emargement.ts",
    code: 'return sha256([\n  d.creneauId, d.inscriptionId,\n  d.trace, d.signeLe.toISOString(),\n  d.ip ?? "", d.userAgent ?? "",\n  ...(d.mode === "LIEN" ? ["LIEN"] : [])]);',
  },
  {
    phrase: "Si vous ne fixez pas de seuil, une compétence se valide à la moitié des points, plus un",
    fichier: "lib/qualiopi/jury/calcul.ts",
    code: "export const seuilParDefaut =\n  (nbCriteres: number, max: number): number =>\n    Math.floor((nbCriteres * max) / 2) + 1;",
  },
] as const;
