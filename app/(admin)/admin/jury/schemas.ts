import { z } from "zod";
import { heureValide, jourExiste, ORDRES_SERIE } from "@/lib/qualiopi/jury/planning";
import { MODALITES_EPREUVE, STATUTS_PASSAGE } from "@/lib/validations/jury";
import { adresseVisioValide } from "@/lib/validations/qualiopi";

// Schémas de l'onglet « Jury » d'une session (épreuves, planning, jurés, e-mails, réouverture) : partagés par les
// fenêtres du navigateur (React Hook Form) et les actions de ./actions.ts, qui les relisent en première ligne. Pas de
// `server-only` ici. Dates et heures saisies en heure de Paris (« 2026-12-03 », « 09:00 »).

const id = z.string().min(1).max(40);
export const jourSchema = z.string().refine(jourExiste, "Choisissez une date.");
export const heureSchema = z.string().refine(heureValide, "Indiquez une heure.");
const minutes = (min: number, max: number) =>
  z
    .number({ error: "Indiquez un nombre de minutes." })
    .int("Un nombre entier de minutes.")
    .min(min, `${min} min au moins.`)
    .max(max, `${max} min au plus.`);

// ---------- Épreuve ----------

export const formulaireEpreuveSchema = z.object({
  grilleId: z.string().min(1, "Choisissez une grille d’évaluation.").max(40),
  // Vide : le titre de la grille
  intitule: z.string().trim().max(200, "200 caractères au plus."),
  modalite: z.enum(MODALITES_EPREUVE),
  lieu: z.string().trim().max(300, "300 caractères au plus."),
  lienVisio: z
    .string()
    .trim()
    .max(500, "500 caractères au plus.")
    .refine((v) => v === "" || adresseVisioValide(v), "Une adresse complète qui commence par https://."),
  dureePresentationMin: minutes(1, 240),
  dureeQuestionsMin: minutes(0, 240),
});
export type FormulaireEpreuve = z.infer<typeof formulaireEpreuveSchema>;

export const epreuveSchema = formulaireEpreuveSchema.extend({ id: id.optional(), sessionId: id });

// ---------- Génération des horaires en série ----------

export const PORTEES_SERIE = ["sans_horaire", "tous"] as const;

export const formulaireSerieSchema = z.object({
  jour: jourSchema,
  heureDebut: heureSchema,
  dureeMin: minutes(5, 480),
  transitionMin: minutes(0, 240),
  pauses: z
    .array(
      z.object({
        apres: z.number({ error: "Indiquez après quel candidat." }).int().min(1, "Après le 1er candidat au plus tôt.").max(200),
        dureeMin: minutes(5, 480),
      }),
    )
    .max(6, "6 pauses au plus."),
  ordre: z.enum(ORDRES_SERIE),
  // Passages sans horaire seulement, ou tous les passages pas encore signés (les horaires déjà posés sont remplacés)
  portee: z.enum(PORTEES_SERIE),
});
export type FormulaireSerie = z.infer<typeof formulaireSerieSchema>;

export const serieSchema = formulaireSerieSchema.extend({ epreuveId: id });

// ---------- Passages ----------

export const formulaireHoraireSchema = z
  .object({ jour: jourSchema, debut: heureSchema, fin: heureSchema })
  .refine((v) => v.fin > v.debut, { message: "La fin doit suivre le début.", path: ["fin"] });
export type FormulaireHoraire = z.infer<typeof formulaireHoraireSchema>;

// Une action par geste de la ligne du planning
export const modifierPassageSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("horaire"), id, jour: jourSchema, debut: heureSchema, fin: heureSchema }).refine((v) => v.fin > v.debut, {
    message: "La fin doit suivre le début.",
    path: ["fin"],
  }),
  // Reporté à une date à fixer : l'horaire est retiré, l'ancien début gardé
  z.object({ action: z.literal("reporter"), id }),
  z.object({ action: z.literal("statut"), id, statut: z.enum(STATUTS_PASSAGE) }),
  z.object({ action: z.literal("livrable"), id, recu: z.boolean() }),
]);
export type ModificationPassage = z.infer<typeof modifierPassageSchema>;

export const idSchema = z.object({ id });
export const ajouterPassagesSchema = z.object({ epreuveId: id });

// ---------- Jurés ----------

export const MODES_AFFECTATION = ["ajouter", "remplacer"] as const;

export const affecterJuresSchema = z
  .object({
    epreuveId: id,
    // Tous les passages d'une journée (jour de Paris), ou des passages choisis
    cible: z.discriminatedUnion("type", [
      z.object({ type: z.literal("jour"), jour: jourSchema }),
      z.object({ type: z.literal("passages"), passageIds: z.array(id).min(1).max(200) }),
    ]),
    jureIds: z.array(id).max(6, "6 jurés au plus par passage."),
    // « ajouter » garde les jurés déjà désignés ; « remplacer » retire ceux qui ne sont pas choisis (sauf s'ils ont signé)
    mode: z.enum(MODES_AFFECTATION),
  })
  .refine((v) => v.mode === "remplacer" || v.jureIds.length > 0, { message: "Choisissez au moins un juré.", path: ["jureIds"] });

export const retirerJureSchema = z.object({ passageId: id, userId: id });

// ---------- E-mails ----------

export const convoquerSchema = z.object({ passageId: id });
// Envoi en masse : 40 convocations au plus par appel (le quota du jour reste le vrai plafond)
export const convoquerPassagesSchema = z.object({ epreuveId: id, passageIds: z.array(id).min(1, "Aucun candidat à convoquer.").max(40, "40 convocations au plus à la fois.") });
// Un juré, ou tous les jurés désignés dans l'épreuve
export const inviterJuresSchema = z.object({ epreuveId: id, userId: id.optional() });

// ---------- Réouverture ----------

export const formulaireReouvertureSchema = z.object({
  motif: z.string().trim().min(10, "Dites pourquoi la grille est rouverte (10 caractères au moins).").max(1000, "1 000 caractères au plus."),
});
export const rouvrirSchema = formulaireReouvertureSchema.extend({ passageId: id });
