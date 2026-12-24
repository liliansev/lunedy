import { z } from "zod";

export const TYPES_LECON = ["VIDEO", "TEXTE", "QUIZ", "ATELIER", "CHECKLIST", "JALON"] as const;

// Titre d'une leçon qui vient d'être ajoutée (aussi affiché par la ligne en attente du constructeur).
export const TITRE_PAR_TYPE: Record<(typeof TYPES_LECON)[number], string> = {
  VIDEO: "Nouvelle vidéo",
  TEXTE: "Nouvelle leçon texte",
  QUIZ: "Nouveau quiz",
  ATELIER: "Nouvel atelier",
  CHECKLIST: "Nouvelle check-list",
  JALON: "Jalon : module terminé",
};

// Adresse lisible tirée d'un titre : « Webhooks et API » → « webhooks-et-api ».
export function slugifier(texte: string) {
  const slug = texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug || "sans-titre";
}

const id = z.string().min(1).max(40);
const titre = z.string().trim().min(1, "Le titre ne peut pas être vide.").max(160, "160 caractères au plus.");
const statut = z.enum(["BROUILLON", "PUBLIEE"]);
// E-mail envoyé à l'élève qui termine le module ou la formation (Markdown, {{prenom}} remplacé) ; vide : aucun e-mail.
const messageFin = z.string().trim().max(4000, "4 000 caractères au plus.");

export const creerFormationSchema = z.object({ titre, tags: z.array(z.string().min(1).max(60)).max(10) });
export type CreerFormationInput = z.infer<typeof creerFormationSchema>;

export const renommerSchema = z.object({ id, titre });
// Module optionnel (bonus) : hors du total de la formation, il ne ferme pas la suite (lib/lecons-comptees.ts).
export const moduleOptionnelSchema = z.object({ id, optionnel: z.boolean() });
export const statutSchema = z.object({ id, statut });
export const idSchema = z.object({ id });
export const deplacerSchema = z.object({ id, sens: z.union([z.literal(-1), z.literal(1)]) });
export const ajouterModuleSchema = z.object({ formationId: id });
export const ajouterLeconSchema = z.object({ moduleId: id, type: z.enum(TYPES_LECON) });
export const contenuSchema = z.object({ id, contenuMd: z.string().max(200_000, "Texte trop long (200 000 caractères au plus).") });

// Sous-titre d'une formation : deux lignes au plus au téléphone (393 px) sous le titre de la page formation de l'élève
// (2026-11-13, à la place d'une ligne de 60 caractères), compteur dans les réglages du constructeur.
export const SOUS_TITRE_MAX = 90;

export const reglagesSchema = z.object({
  id,
  slug: z
    .string()
    .trim()
    .min(1, "L’adresse ne peut pas être vide.")
    .max(80, "80 caractères au plus.")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lettres minuscules sans accent, chiffres et tirets seulement, par exemple gestion-de-projet."),
  // Sous le titre de la page formation de l'élève, sur deux lignes au plus (components/eleve/entete-formation.tsx).
  sousTitre: z.string().trim().max(SOUS_TITRE_MAX, `Trop long pour deux lignes : raccourcissez-le à ${SOUS_TITRE_MAX} caractères.`),
  // Couverture sur canevas : mot-titre court (« Make ») et surtitre en mono ; vides, la couverture prend le titre.
  motTitre: z.string().trim().max(24, "24 caractères au plus : un ou deux mots."),
  surtitre: z.string().trim().max(48, "48 caractères au plus."),
  description: z.string().trim().max(4000, "4 000 caractères au plus."),
  // Leçons dans l'ordre (lib/ordre-lecons.ts)
  ordreImpose: z.boolean(),
  messageFin,
  tags: z.array(z.string().min(1).max(60)).max(10),
});
export type ReglagesInput = z.infer<typeof reglagesSchema>;

// Message de fin d'un module, réglé dans sa fenêtre (« Message de fin… »).
export const messageFinModuleSchema = z.object({ id, messageFin });
export type MessageFinModuleInput = z.infer<typeof messageFinModuleSchema>;

// Ouverture différée d'un module : dès l'accès, tant de jours après le début de l'accès, ou à partir d'une date (heure de Paris).
export const ouvertureModuleSchema = z.discriminatedUnion("mode", [
  z.object({ id, mode: z.literal("acces") }),
  z.object({
    id,
    mode: z.literal("jours"),
    jours: z.number({ message: "Indiquez un nombre de jours." }).int("Un nombre entier de jours.").min(1, "Au moins 1 jour.").max(730, "Deux ans au plus."),
  }),
  z.object({ id, mode: z.literal("date"), date: z.iso.date({ message: "Choisissez une date." }) }),
]);
export type OuvertureModuleInput = z.infer<typeof ouvertureModuleSchema>;
