import { z } from "zod";
import { FINE } from "@/lib/typographie";
import { CLES_FONCTIONS, type CleFonction } from "@/lib/fonctions-base";

// Exemple du message d'erreur : adresse neutre (schéma partagé avec
// le navigateur : marque de la construction, lib/marque-base.ts)
const ADRESSE_INVALIDE = `Saisissez une adresse e-mail valide, par exemple contact@votre-domaine.fr.`;

// Réglages du site (/admin/reglages) et page d'aide de l'élève (/aide). Partagé entre navigateur et serveur.

const EMAIL = z.email();

function estHttps(adresse: string) {
  try {
    const url = new URL(adresse);
    return url.protocol === "https:" && url.hostname.includes(".");
  } catch {
    return false;
  }
}

function estMailto(adresse: string) {
  if (!/^mailto:/i.test(adresse)) return false;
  try {
    return EMAIL.safeParse(decodeURIComponent(adresse.slice(7).split("?")[0] ?? "")).success;
  } catch {
    return false;
  }
}

// Adresse d'un lien de la barre latérale : une page (https://) ou une adresse e-mail (mailto:). Une adresse e-mail
// collée seule devient un lien mailto:.
const adresseLien = z
  .string()
  .trim()
  .max(500, "500 caractères au plus.")
  .transform((v) => (EMAIL.safeParse(v).success ? `mailto:${v}` : v))
  .refine((v) => v !== "", "Collez l’adresse du lien.")
  .refine((v) => estHttps(v) || estMailto(v), "Collez une adresse complète, qui commence par https:// (ou mailto: pour une adresse e-mail).");

export const lienSchema = z
  .object({
    libelle: z.string().trim().min(1, "Donnez un libellé au lien.").max(40, `40 caractères au plus${FINE}: le libellé tient dans la barre latérale.`),
    url: adresseLien,
    // « tous » : tous les élèves ; « tags » : ceux qui ont un accès actif à l'un des groupes d'accès choisis
    public: z.enum(["tous", "tags"]),
    tags: z.array(z.string().min(1).max(60)).max(20),
  })
  .refine((v) => v.public === "tous" || v.tags.length > 0, {
    message: "Choisissez au moins un groupe d’accès, ou montrez le lien à tous les élèves.",
    path: ["tags"],
  });
export type LienEntree = z.input<typeof lienSchema>;
export type LienSortie = z.output<typeof lienSchema>;

export const idSchema = z.object({ id: z.string().min(1).max(40) });
export const modifierLienSchema = z.object({ id: z.string().min(1).max(40), lien: lienSchema });
export const deplacerLienSchema = z.object({ id: z.string().min(1).max(40), sens: z.enum(["haut", "bas"]) });

// Genre d'un lien, pour son icône dans la barre latérale (jamais de logo de marque) : discussion (WhatsApp, Discord),
// e-mail, ou page web.
export type GenreLien = "discussion" | "email" | "web";
const DISCUSSION = ["whatsapp.com", "wa.me", "discord.gg", "discord.com", "discordapp.com"];

export function genreLien(url: string): GenreLien {
  if (/^mailto:/i.test(url)) return "email";
  try {
    const hote = new URL(url).hostname.toLowerCase();
    return DISCUSSION.some((d) => hote === d || hote.endsWith(`.${d}`)) ? "discussion" : "web";
  } catch {
    return "web";
  }
}

// Contact et expéditeur. L'adresse d'expéditeur doit être sur le domaine validé chez Resend : le serveur le vérifie
// (domaine de EMAIL_FROM) et envoie un e-mail d'essai avant d'enregistrer un nouvel expéditeur. Le nom est écrit entre
// guillemets dans l'en-tête, `"` et `\` échappés (lib/email.ts, formaterExpediteur) : seuls les chevrons, qui
// ressemblent à une adresse, et les retours à la ligne, qui couperaient l'en-tête, sont refusés.
const adresseFacultative = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || EMAIL.safeParse(v).success, ADRESSE_INVALIDE);

export const contactSchema = z
  .object({
    contact: z.string().trim().toLowerCase().pipe(z.email(ADRESSE_INVALIDE)),
    expediteurNom: z
      .string()
      .trim()
      .max(60, "60 caractères au plus.")
      .refine((v) => !/[<>]/.test(v), "Sans chevrons (< ou >).")
      .refine((v) => !/\p{Cc}/u.test(v), "Sur une seule ligne, sans caractère de contrôle."),
    expediteurEmail: adresseFacultative,
  })
  .refine((v) => !v.expediteurNom || v.expediteurEmail, {
    message: "Indiquez l’adresse qui envoie les e-mails, ou videz le nom.",
    path: ["expediteurEmail"],
  });
export type ContactEntree = z.input<typeof contactSchema>;

// Page d'aide en Markdown ; vide, l'élève lit le texte par défaut (components/eleve/aide/aide-par-defaut.ts).
export const AIDE_MAX = 20_000;
export const aideSchema = z.object({ aideMd: z.string().max(AIDE_MAX, `20${FINE}000 caractères au plus.`) });
export type AideEntree = z.input<typeof aideSchema>;

// « Proposer un sujet de vidéo » (page d'aide) : 10 à 1 000 caractères, 5 propositions par jour et par élève au plus.
export const SUGGESTION_MIN = 10;
export const SUGGESTION_MAX = 1000;
export const SUGGESTIONS_PAR_JOUR = 5;
export const suggestionSchema = z.object({
  texte: z
    .string()
    .trim()
    .min(SUGGESTION_MIN, `Décrivez le sujet en ${SUGGESTION_MIN} caractères au moins.`)
    .max(SUGGESTION_MAX, `1${FINE}000 caractères au plus.`),
});
export type SuggestionEntree = z.input<typeof suggestionSchema>;

export const traiterSuggestionSchema = z.object({ id: z.string().min(1).max(40), traitee: z.boolean() });

// Interrupteur d'une fonction (/admin/reglages/fonctions, lib/fonctions-base.ts)
export const fonctionSchema = z.object({ cle: z.enum(CLES_FONCTIONS as [CleFonction, ...CleFonction[]]), active: z.boolean() });
export type FonctionEntree = z.infer<typeof fonctionSchema>;
