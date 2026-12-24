// Schéma des services d'un organisme, JSON chiffré dans `organisme.config`. Sans dépendance autre que zod : lu par le
// serveur (lib/organisme/registre.ts) et par les scripts de scripts/orgs/, y compris dans l'image « migrate »
// (Dockerfile). Les scripts l'appliquent en strict avant toute écriture : une clé mal tapée ou une valeur invalide est
// refusée, au lieu de rendre l'organisme illisible au registre.
import { z } from "zod";

// Réglages de services de l'organisme, JSON chiffré dans `organisme.config` : chaque clé est facultative.
export const servicesSchema = z.object({
  // Préfixe R2 d'une installation existante inscrite au registre (souvent vide)
  prefixeR2: z.string().max(80).optional(),
  // Envoi d'e-mails branché par l'organisme
  resend: z.object({ cle: z.string().min(10), expediteur: z.string().min(3) }).optional(),
  // Compte Stripe relié par Connect (acct_…)
  stripe: z.object({ compte: z.string().regex(/^acct_[A-Za-z0-9]+$/) }).optional(),
  // Connexion avec Google : client OAuth de l'organisme (Google Cloud, type « application Web », adresse de retour
  // https://<hôte principal>/api/auth/callback/google) ; sans lui, lien par e-mail seulement
  google: z.object({ clientId: z.string().regex(/^\d+-[\w-]+\.apps\.googleusercontent\.com$/), clientSecret: z.string().min(20) }).optional(),
  // Jeton Vimeo de l'organisme
  vimeo: z.object({ jeton: z.string().min(10) }).optional(),
  // Empreinte (sha256) de la clé de l'API d'accès de l'organisme
  automatisation: z.object({ empreinte: z.string().regex(/^[0-9a-f]{64}$/) }).optional(),
  // Secret Better-Auth d'une installation existante inscrite au registre (sessions et liens déjà envoyés gardés)
  secret: z.string().min(32).optional(),
  // Plafonds d'e-mails par jour (lib/quota-email.ts), selon l'offre Resend de l'organisme ; offre gratuite par défaut
  quotas: z
    .object({
      facultatifs: z.number().int().min(1).max(100_000).optional(),
      rappels: z.number().int().min(1).max(100_000).optional(),
      relances: z.number().int().min(1).max(100_000).optional(),
    })
    .optional(),
});
export type ServicesOrganisme = z.infer<typeof servicesSchema>;
