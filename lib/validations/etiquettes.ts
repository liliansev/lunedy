import { z } from "zod";
import type { CouleurTag } from "@/generated/prisma/enums";
import { COULEURS_TAG } from "@/lib/validations/tags";

// Tag tel que le reçoivent les sélecteurs de l'admin (lib/etiquettes.ts, etiquettesChoix) : `archive`, retiré des choix
// sauf s'il est déjà posé ; `emailAuAjout`, une automatisation active de ce tag envoie un e-mail d'accès ;
// `agitAuRetrait`, une automatisation active réagit à son retrait.
export type EtiquetteChoix = { id: string; nom: string; couleur: CouleurTag; archive: boolean; emailAuAjout: boolean; agitAuRetrait: boolean };

// Tags des membres (modèle Etiquette, lib/etiquettes.ts) : étiquettes de segmentation pour l'admin seul. Même palette
// que les groupes d'accès, même ordre d'attribution.

export const nomEtiquette = z
  .string({ error: "Donnez un nom au tag." })
  .trim()
  .transform((n) => n.replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Donnez un nom au tag.").max(40, "40 caractères au plus."));
const couleur = z.enum(COULEURS_TAG);
const id = z.string().min(1).max(40);
// Membres visés d'un coup (sélection de la liste des élèves) : au-delà, l'écran découpe
export const MAX_MEMBRES = 500;
// Opération en masse (liste des élèves) : au-delà de ce nombre d'élèves, les automatisations s'appliquent sans e-mail
// d'accès, pour ne pas épuiser le quota Resend (100 e-mails par jour, liens de connexion compris)
export const SEUIL_MASSE_SILENCIEUSE = 20;
const ids = (max: number, vide: string) => z.array(id).min(1, vide).max(max).transform((l) => [...new Set(l)]);

// Couleur facultative : à défaut, la première teinte libre, puis la moins portée (prochaineCouleur)
export const creerEtiquetteSchema = z.object({ nom: nomEtiquette, couleur: couleur.optional() });
export type CreerEtiquetteInput = z.input<typeof creerEtiquetteSchema>;

export const renommerEtiquetteSchema = z.object({ id, nom: nomEtiquette });
export const recolorerEtiquetteSchema = z.object({ id, couleur });
// Archiver (vrai) ou désarchiver (faux)
export const archiverEtiquetteSchema = z.object({ id, archive: z.boolean() });
export const etiquetteIdSchema = z.object({ id });

// Poser ou retirer un ou plusieurs tags sur un ou plusieurs membres
export const membresEtiquettesSchema = z.object({
  etiquetteIds: ids(20, "Choisissez au moins un tag."),
  userIds: ids(MAX_MEMBRES, "Choisissez au moins un membre."),
});
export type MembresEtiquettesInput = z.input<typeof membresEtiquettesSchema>;

// Champ `tags` de l'API d'accès : noms de tags posés sur l'élève, créés s'ils n'existent pas. Doublons à la casse près
// retirés.
export const nomsEtiquettesSchema = z
  .array(nomEtiquette)
  .max(10, "10 tags au plus.")
  .transform((noms) => noms.filter((n, i) => noms.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i));
