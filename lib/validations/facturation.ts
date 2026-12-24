import { z } from "zod";
import { FINE } from "@/lib/typographie";
import { OUTILS } from "@/lib/facturation/outils";

// Relier un outil de facturation (/admin/reglages/facturation) et facturer une session. Partagé avec le navigateur.

export const relierSchema = z
  .object({
    outil: z.enum(OUTILS),
    cle: z
      .string()
      .trim()
      .min(1, "Collez la clé.")
      .max(4000, "Cette clé est trop longue.")
      // Une clé part dans un en-tête HTTP : ni espace, ni retour à la ligne, ni accent
      .regex(/^[\x21-\x7e]+$/, `Cette clé contient un espace ou un caractère inattendu${FINE}: copiez-la de nouveau.`),
  })
  .refine((v) => v.outil !== "QONTO" || /^[^:]+:[^:]+$/.test(v.cle), {
    path: ["cle"],
    message: `Il faut l’identifiant et la clé secrète, séparés par deux-points${FINE}: identifiant:clé.`,
  });
export type RelierEntree = z.infer<typeof relierSchema>;

export const ibanSchema = z.object({ iban: z.string().min(10).max(40) });

export const comptesSchema = z.array(z.object({ iban: z.string(), nom: z.string() }));

export const creerBrouillonSchema = z.object({
  sessionId: z.string().min(1).max(60),
  payeur: z.string().min(1).max(300),
  // Montant affiché quand l'admin a cliqué : s'il a changé entre-temps, rien ne part
  totalCentimes: z.number().int().positive(),
});
export const sessionFactureeSchema = z.object({ sessionId: z.string().min(1).max(60) });
export const oublierSchema = z.object({ factureId: z.string().min(1).max(60) });
