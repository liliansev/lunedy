import { z } from "zod";

export { EXTENSIONS_DEPOT, TAILLE_MAX_DEPOT, TYPES_DEPOT } from "@/lib/lecon-bornes";

const ligne = z.string().trim().min(1).max(300, "300 caractères au plus par ligne.");

// Contenu de Lecon.donnees pour une leçon de type ATELIER : la consigne détaillée et la correction type,
// ouverte à l'élève après son dépôt. Le texte d'introduction reste dans contenuMd.
export const donneesAtelierSchema = z.object({
  objectif: z.string().trim().min(1, "Écrivez l’objectif de l’atelier.").max(500, "500 caractères au plus."),
  duree: z.string().trim().max(40, "40 caractères au plus."),
  livrable: z.string().trim().max(160, "160 caractères au plus."),
  etapes: z.array(ligne).min(1, "Écrivez au moins une étape.").max(20, "20 étapes au plus."),
  verifications: z.array(ligne).max(20, "20 vérifications au plus."),
  correctionMd: z.string().max(20_000, "20 000 caractères au plus."),
});
export type DonneesAtelier = z.infer<typeof donneesAtelierSchema>;

export const enregistrerAtelierSchema = donneesAtelierSchema.extend({ id: z.string().min(1).max(40) });

// Dépôt d'un élève : un fichier (envoyé à part), un lien, un message ; au moins le fichier ou le lien.
export const depotSchema = z.object({
  lien: z
    .string()
    .trim()
    .max(2000, "Adresse trop longue : 2 000 caractères au plus.")
    .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Collez une adresse complète, qui commence par https://."),
  message: z.string().trim().max(2000, "2 000 caractères au plus."),
});

export const corrigerDepotSchema = z.object({
  depotId: z.string().min(1).max(40),
  correction: z.string().trim().min(1, "Écrivez votre retour avant de l’envoyer.").max(5000, "5 000 caractères au plus."),
});

// Dépôts par élève, par atelier et par 24 h
export const DEPOTS_PAR_JOUR = 10;
