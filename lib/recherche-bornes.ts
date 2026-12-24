// Bornes d'une recherche, en nombre de caractères : partagées par le serveur (lib/validations/recherche.ts) et les
// palettes du navigateur. À part de la validation pour que Zod ne suive pas la palette sur toutes les pages.
export const LONGUEUR_MIN = 2;
export const LONGUEUR_MAX = 100;
