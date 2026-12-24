import { z } from "zod";
import { FINE, INSECABLE } from "@/lib/typographie";
import { sallesLiveSchema } from "@/lib/validations/salles";

const jour = z.iso.date("Choisissez une date.");
const VISIO = /(meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|whereby\.com)\//i;
const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide.");

export const evenementSchema = z
  .object({
    titre: z
      .string()
      .trim()
      .min(1, "Donnez un titre au live.")
      .max(160, "160 caractères au plus.")
      .refine((v) => !VISIO.test(v), "Le lien de la visio va dans son champ, pas dans le titre."),
    description: z
      .string()
      .trim()
      .max(2000, `2${FINE}000 caractères au plus.`)
      // Le lien de la visio ne doit être montré que 15 minutes avant : il a son propre champ.
      .refine((v) => !VISIO.test(v), `Le lien de la visio va dans son champ${FINE}: il n’est montré aux élèves que 15${INSECABLE}minutes avant le début.`),
    jour,
    debut: heure,
    fin: heure,
    lienMeet: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Collez une adresse complète, qui commence par https://."),
    // Autres salles du même live, au choix de l'élève (ateliers en parallèle, un formateur par groupe)
    salles: sallesLiveSchema,
    tags: z.array(z.string().min(1).max(60)).max(10),
    rediffusionLeconId: z.string().max(40),
  })
  // Une fin plus tôt que le début compte pour le lendemain (live de 22 h 30 à 0 h 30).
  .refine((v) => v.fin !== v.debut, { message: "La fin doit être différente du début.", path: ["fin"] })
  .refine((v) => !v.salles.length || v.lienMeet !== "", { message: "Indiquez d’abord le lien de la salle principale.", path: ["lienMeet"] });
export type EvenementInput = z.infer<typeof evenementSchema>;

export const modifierEvenementSchema = z.object({ id: z.string().min(1).max(40), evenement: evenementSchema });
export const evenementIdSchema = z.object({ id: z.string().min(1).max(40) });

// « Me rappeler » : l'élève demande ou annule le rappel par e-mail d'un live.
export const rappelSchema = z.object({ evenementId: z.string().min(1).max(40), actif: z.boolean() });
export type RappelInput = z.infer<typeof rappelSchema>;
