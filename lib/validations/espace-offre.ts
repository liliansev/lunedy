import { z } from "zod";
import { FINE, INSECABLE } from "@/lib/typographie";

// Espace du participant à un tag (/espaces/<clé>) : sujet de projet et thèmes proposés pour les lives. Partagé entre le
// navigateur (React Hook Form) et les actions serveur (app/(eleve)/espaces/actions.ts). Mêmes bornes que l'admin.

// Sujet de projet : 10 à 2 000 caractères.
export const SUJET_MIN = 10;
export const SUJET_MAX = 2000;
// Thème proposé pour un live : 3 à 300 caractères, 5 au plus par live et par participant (le surplus attendra un
// prochain live : l'admin les lit tous avant de préparer le sien).
export const THEME_MIN = 3;
export const THEME_MAX = 300;
export const THEMES_PAR_LIVE = 5;

// Identifiant d'une ligne (cuid) ou clé d'un tag, dans l'adresse ou un formulaire : bornés, rien d'autre.
const identifiant = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/);
export const cleTagSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[A-Za-z0-9_-]+$/);

export const sujetSchema = z.object({
  cle: cleTagSchema,
  texte: z
    .string()
    .trim()
    .min(SUJET_MIN, `Décrivez votre projet en ${SUJET_MIN}${INSECABLE}caractères au moins.`)
    .max(SUJET_MAX, `2${FINE}000${INSECABLE}caractères au plus.`),
});
export type SujetEntree = z.input<typeof sujetSchema>;

export const themeSchema = z.object({
  evenementId: identifiant,
  texte: z
    .string()
    .trim()
    .min(THEME_MIN, `Écrivez votre thème en ${THEME_MIN}${INSECABLE}caractères au moins.`)
    .max(THEME_MAX, `${THEME_MAX}${INSECABLE}caractères au plus.`),
});
export type ThemeEntree = z.input<typeof themeSchema>;

export const retirerThemeSchema = z.object({ id: identifiant });

// Retour de /lives/<id>/rejoindre sur la page des lives (?rejoindre=…) : le lien s'ouvre 15 min avant, le live est
// terminé, le live est réservé à d'autres participants, ou son lien de visio n'est pas encore renseigné.
export const RAISONS_REJOINDRE = ["pas-encore", "termine", "reserve", "sans-lien"] as const;
export type RaisonRejoindre = (typeof RAISONS_REJOINDRE)[number];
export const raisonRejoindreSchema = z.enum(RAISONS_REJOINDRE);
export const idLiveSchema = identifiant;
