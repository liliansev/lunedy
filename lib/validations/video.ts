import { z } from "zod";

// Morceaux de 8 Mo : au-dessus du minimum de R2 (5 Mo) et sous la limite des requêtes de Next (10 Mo).
export const TAILLE_PARTIE = 8 * 1024 * 1024;
export const TAILLE_MAX = 8 * 1024 ** 3;

export const demarrerEnvoiSchema = z.object({
  leconId: z.string().min(1).max(40),
  nom: z.string().trim().min(1).max(200),
  taille: z.number().int().min(1).max(TAILLE_MAX, "8 Go au plus par vidéo."),
  type: z.string().regex(/^video\//, "Choisissez un fichier vidéo (MP4, MOV…)."),
});

export const terminerEnvoiSchema = z.object({
  parties: z
    .array(z.object({ numero: z.number().int().min(1).max(10_000), etag: z.string().min(1).max(200) }))
    .min(1)
    .max(10_000),
});
