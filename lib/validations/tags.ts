import { z } from "zod";

// Palette fixe, dans l'ordre d'attribution
export const COULEURS_TAG = ["SARCELLE", "ORANGE", "BLEU", "ROSE", "OLIVE", "VIOLET"] as const;
export type CouleurTagChoisie = (typeof COULEURS_TAG)[number];
export const LIBELLE_COULEUR: Record<CouleurTagChoisie, string> = {
  SARCELLE: "Sarcelle",
  ORANGE: "Orange",
  BLEU: "Bleu",
  ROSE: "Rose",
  OLIVE: "Olive",
  VIOLET: "Violet",
};

// Couleur proposée pour un nouveau groupe d'accès (modèle `Tag`, nom historique) : la première teinte libre, sinon la moins portée (la première dans l'ordre à égalité).
export function prochaineCouleur(prises: readonly CouleurTagChoisie[]): CouleurTagChoisie {
  const usage = (c: CouleurTagChoisie) => prises.filter((p) => p === c).length;
  return COULEURS_TAG.reduce((choix, c) => (usage(c) < usage(choix) ? c : choix), COULEURS_TAG[0]);
}

const nom = z.string().trim().min(1, "Donnez un nom au groupe d’accès.").max(40, "40 caractères au plus.");
const couleur = z.enum(COULEURS_TAG);
// Identifiants des formations que le groupe ouvre
const formations = z.array(z.string().min(1).max(40)).max(50);

export const tagSchema = z.object({ nom, couleur, formations });
export type TagInput = z.infer<typeof tagSchema>;

// Modification : seulement ce qui a changé dans la fenêtre (formations cochées et décochées), pour ne pas défaire
// un rattachement fait entre-temps ailleurs (réglages d'une formation, autre onglet).
export const modifierTagSchema = z.object({ id: z.string().min(1).max(40), nom, couleur, ajouts: formations, retraits: formations });
export type ModifierTagInput = z.infer<typeof modifierTagSchema>;

export const supprimerTagSchema = z.object({ id: z.string().min(1).max(40) });
// Archiver (vrai) ou désarchiver (faux) un groupe d'accès
export const archiverTagSchema = z.object({ id: z.string().min(1).max(40), archive: z.boolean() });
