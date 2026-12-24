import { z } from "zod";
import { FINE } from "@/lib/typographie";
import { FICHES, OUTILS } from "@/lib/facturation/outils";

// Relier un outil de facturation (/admin/reglages/facturation) et facturer une session. Partagé avec le navigateur.

// Une clé part dans un en-tête HTTP : ni espace, ni retour à la ligne, ni accent
const IMPRIMABLE = /^[\x21-\x7e]+$/;

export const relierSchema = z
  .object({
    outil: z.enum(OUTILS),
    identifiant: z.string().trim().max(400, "Cet identifiant est trop long."),
    cle: z
      .string()
      .trim()
      .min(1, "Collez la clé.")
      .max(4000, "Cette clé est trop longue.")
      .regex(IMPRIMABLE, `Cette clé contient un espace ou un caractère inattendu${FINE}: copiez-la de nouveau.`),
  })
  .superRefine((v, ctx) => {
    if (!FICHES[v.outil].identifiant) return;
    if (!v.identifiant) ctx.addIssue({ code: "custom", path: ["identifiant"], message: "Collez l’identifiant." });
    else if (!IMPRIMABLE.test(v.identifiant) || v.identifiant.includes(":"))
      ctx.addIssue({ code: "custom", path: ["identifiant"], message: `Cet identifiant contient un caractère inattendu${FINE}: copiez-le de nouveau.` });
    if (v.cle.includes(":")) ctx.addIssue({ code: "custom", path: ["cle"], message: "Collez la clé secrète seule, sans l’identifiant." });
  });
export type RelierEntree = z.infer<typeof relierSchema>;

// Ce que l'outil attend en une seule valeur
export const cleComplete = (v: RelierEntree) => (FICHES[v.outil].identifiant ? `${v.identifiant}:${v.cle}` : v.cle);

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
