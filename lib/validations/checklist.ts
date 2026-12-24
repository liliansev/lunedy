import { z } from "zod";

export const MAX_ETAPES = 40;

// Chaque étape garde son identifiant quand on la déplace ou la renomme : les cases cochées par les élèves
// (Progression.etat) désignent des identifiants, jamais des places dans la liste.
const etapeId = z.string().regex(/^[a-z0-9]{4,24}$/, "Identifiant d’étape invalide. Rechargez la page.");
const texte = z.string().trim().min(1, "Une étape est vide.").max(300, "300 caractères au plus par étape.");
const elements = z
  .array(z.object({ id: etapeId, texte }))
  .min(1, "Ajoutez au moins une étape.")
  .max(MAX_ETAPES, `${MAX_ETAPES} étapes au plus.`)
  .refine((liste) => new Set(liste.map((e) => e.id)).size === liste.length, "Étapes en double. Rechargez la page.");

// Contenu de Lecon.donnees pour une leçon de type CHECKLIST.
export const donneesChecklistSchema = z.object({ elements });
export type DonneesChecklist = z.infer<typeof donneesChecklistSchema>;

// État de l'élève dans Progression.etat : les identifiants des étapes cochées.
export const etatChecklistSchema = z.object({ coches: z.array(etapeId).max(MAX_ETAPES) });

// L'ensemble coché est envoyé en entier à chaque clic : rejouer un envoi ne change rien.
export const enregistrerChecklistSchema = z.object({ leconId: z.string().min(1).max(40), coches: z.array(etapeId).max(MAX_ETAPES) });

// Constructeur : la liste complète, dans l'ordre.
export const enregistrerEtapesSchema = z.object({ id: z.string().min(1).max(40), elements });
