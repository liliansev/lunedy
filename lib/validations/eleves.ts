import { z } from "zod";

export const FILTRES_ELEVES = ["tous", "actifs", "bientot", "invitations", "sans-acces"] as const;
export type FiltreEleves = (typeof FILTRES_ELEVES)[number];

// Paramètres d'URL de la liste des élèves : une valeur invalide retombe sur la valeur par défaut au lieu d'une erreur.
export const rechercheElevesSchema = z.object({
  q: z.string().trim().max(120).catch(""),
  filtre: z.enum(FILTRES_ELEVES).catch("tous"),
  // Clé d'un groupe d'accès (modèle `Tag`) : la liste ne garde que les élèves qui l'ont reçu (une clé inconnue est ignorée
  // par la page)
  tag: z.string().trim().max(60).catch(""),
  // Identifiant d'un tag (modèle Etiquette, lib/etiquettes.ts) : seulement les élèves qui le portent ; se combine avec le
  // groupe d'accès et le filtre d'accès (un identifiant inconnu est ignoré par la page)
  etiquette: z.string().trim().max(40).catch(""),
  // Membres concernés par une automatisation (lien de sa ligne ou de son alerte) : « abandons:<automatisation> » (abandons
  // des 30 derniers jours) ou « alerte:<lot> » (membres d'un e-mail d'alerte) ; une valeur mal formée est ignorée
  concerne: z
    .string()
    .trim()
    .regex(/^(abandons|alerte):[A-Za-z0-9_-]{1,40}$/)
    .catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type ParametresEleves = z.infer<typeof rechercheElevesSchema>;

// Lit un paramètre d'URL qui peut arriver en double (`?q=a&q=b`) : on garde le premier.
export function premier(valeur: string | string[] | undefined) {
  return Array.isArray(valeur) ? valeur[0] : valeur;
}

// Adresse de la liste pour une recherche donnée : les valeurs par défaut restent hors de l'URL.
export function adresseEleves({ q = "", filtre = "tous", tag = "", etiquette = "", concerne = "", page = 1 }: Partial<ParametresEleves>) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (filtre !== "tous") params.set("filtre", filtre);
  if (tag) params.set("tag", tag);
  if (etiquette) params.set("etiquette", etiquette);
  if (concerne) params.set("concerne", concerne);
  if (page > 1) params.set("page", String(page));
  const chaine = params.toString();
  return chaine ? `/admin/eleves?${chaine}` : "/admin/eleves";
}

// Nom d'un élève corrigé depuis sa fiche (un élève ne change pas son nom lui-même : Better-Auth ferme /update-user).
export const renommerEleveSchema = z.object({
  userId: z.string().min(1).max(60),
  nom: z.string().trim().min(1, "Le nom ne peut pas être vide.").max(120, "120 caractères au plus."),
});
export type RenommerEleveInput = z.infer<typeof renommerEleveSchema>;

// « Modifier l'élève » (menu « … » de sa fiche) : son nom et l'adresse avec laquelle il se connecte.
export const modifierEleveSchema = renommerEleveSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email("Saisissez une adresse e-mail valide, par exemple prenom@exemple.fr.")),
});
export type ModifierEleveInput = z.input<typeof modifierEleveSchema>;

// « Supprimer l'élève » : l'équipe recopie l'adresse de l'élève pour confirmer, comparée à celle du compte par le serveur.
export const supprimerEleveSchema = z.object({
  userId: z.string().min(1).max(60),
  confirmation: z.string().trim().toLowerCase().min(1, "Recopiez l’adresse e-mail de l’élève pour confirmer."),
});
export type SupprimerEleveInput = z.input<typeof supprimerEleveSchema>;

// « Écrire à l'élève » (menu « … » de sa fiche) : objet et message en Markdown réduit, mêmes limites que l'e-mail d'une
// automatisation. `essai` : l'e-mail part à l'administrateur, pas à l'élève (prénom de l'élève gardé, pour relire le rendu).
export const OBJET_EMAIL_MAX = 150;
export const MESSAGE_EMAIL_MAX = 10_000;
export const ecrireEleveSchema = z.object({
  userId: z.string().min(1).max(60),
  objet: z.string().trim().min(1, "Écrivez l’objet de l’e-mail.").max(OBJET_EMAIL_MAX, `${OBJET_EMAIL_MAX} caractères au plus.`),
  message: z.string().trim().min(1, "Écrivez le message.").max(MESSAGE_EMAIL_MAX, `${MESSAGE_EMAIL_MAX} caractères au plus.`),
  essai: z.boolean().default(false),
});
export type EcrireEleveInput = z.input<typeof ecrireEleveSchema>;
