import { z } from "zod";
import { BAREME_DEFAUT, NIVEAUX_MAX, NIVEAUX_MIN, NOTE_PLAFOND, noteMax, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { FINE } from "@/lib/typographie";
import { siretSchema, texteFacultatif } from "@/lib/validations/qualiopi";

// Épreuves de certification avec jury (pack Qualiopi, branche claude/jury, 2026-11-19) : schémas et libellés partagés par
// l'administration, l'espace jury, l'espace stagiaire, les documents et le seed. Sans `server-only`. Les données JSON de
// la base (EpreuveCertification.instantane, PassageEpreuve.autoEvaluation) sont relues avec ces schémas à chaque lecture.

export type { ValeurNote };

export const TYPES_CERTIFICATION = ["RNCP", "RS", "AUTRE"] as const;
export const MODALITES_EPREUVE = ["PRESENTIEL", "VISIO"] as const;
export const STATUTS_PASSAGE = ["A_PLANIFIER", "PLANIFIE", "PASSE", "ABSENT", "REPORTE"] as const;
export const DECISIONS_JURY = ["VALIDE", "NON_VALIDE"] as const;

export const LIBELLES_TYPE_CERTIFICATION: Record<(typeof TYPES_CERTIFICATION)[number], string> = {
  RNCP: "Répertoire national (RNCP)",
  RS: "Répertoire spécifique (RS)",
  AUTRE: "Autre certification",
};
export const LIBELLES_MODALITE_EPREUVE: Record<(typeof MODALITES_EPREUVE)[number], string> = {
  PRESENTIEL: "En présentiel",
  VISIO: "En visio",
};
export const LIBELLES_STATUT_PASSAGE: Record<(typeof STATUTS_PASSAGE)[number], string> = {
  A_PLANIFIER: "À planifier",
  PLANIFIE: "Planifié",
  PASSE: "Passé",
  ABSENT: "Absent",
  REPORTE: "Reporté",
};

// Une note de critère. Sa présence dans l'échelle de la grille se vérifie à l'écriture, sur l'instantané de l'épreuve.
export const valeurNoteSchema = z.number().int().min(0).max(NOTE_PLAFOND) satisfies z.ZodType<ValeurNote>;

// ---------- Barème (échelle de notes, règle de décision, mot employé) ----------

export const OBJETS_EVALUES = ["BLOC", "CERTIFICATION", "EPREUVE"] as const;

const niveauSchema = z.object({
  valeur: z
    .number({ error: "Un nombre entier de points." })
    .int("Un nombre entier de points.")
    .min(0, "0 point au moins.")
    .max(NOTE_PLAFOND, `${NOTE_PLAFOND} points au plus.`),
  libelle: z.string().trim().min(1, "Nommez ce niveau.").max(40, "40 caractères au plus."),
});

const minimumSchema = z.number({ error: "Un nombre entier." }).int("Un nombre entier.").min(1, "Au moins 1.");
export const regleDecisionSchema = z.discriminatedUnion("regle", [
  z.object({ regle: z.literal("TOUTES") }),
  z.object({ regle: z.literal("NOMBRE"), minimum: minimumSchema }),
  z.object({ regle: z.literal("TOTAL"), minimum: minimumSchema }),
]);

// Niveaux du plus bas au plus haut : la note la plus haute est la dernière, les points ne se répètent pas
export const echelleSchema = z
  .array(niveauSchema)
  .min(NIVEAUX_MIN, `${NIVEAUX_MIN} niveaux au moins.`)
  .max(NIVEAUX_MAX, `${NIVEAUX_MAX} niveaux au plus.`)
  .superRefine((niveaux, ctx) => {
    niveaux.forEach((n, i) => {
      if (i > 0 && n.valeur <= niveaux[i - 1].valeur) ctx.addIssue({ code: "custom", path: [i, "valeur"], message: "Plus de points que le niveau précédent." });
    });
  });

export const baremeSchema = z.object({ echelle: echelleSchema, decision: regleDecisionSchema, objet: z.enum(OBJETS_EVALUES) });

const idSchema = z.string().min(1).max(40);

// ---------- Grille d'évaluation (éditeur de l'administration) ----------

export const critereGrilleSchema = z.object({
  id: idSchema.optional(),
  texte: z.string().trim().min(3, "Écrivez le critère (3 caractères au moins).").max(600, "600 caractères au plus."),
});

export const competenceGrilleSchema = z.object({
  id: idSchema.optional(),
  code: z.string().trim().min(1, `Donnez un code à la compétence (ex.${FINE}: C1).`).max(12, "12 caractères au plus."),
  intitule: z.string().trim().min(3, "Écrivez l’intitulé de la compétence.").max(300, "300 caractères au plus."),
  // Points requis ; vide : plus de la moitié des points (seuilParDefaut)
  seuil: z.number().int("Un nombre entier de points.").min(1, "Au moins 1 point.").nullable().optional(),
  criteres: z.array(critereGrilleSchema).min(1, "Au moins un critère par compétence.").max(12, "12 critères au plus par compétence."),
});

// Code de la certification : espaces retirés, préfixe « RNCP » ou « RS » retiré quand des chiffres suivent (« RNCP 12345 »
// devient « 12345 », affiché « RNCP12345 » par codeCertification) ; vide : null
const codeCertificationSchema = z
  .string()
  .trim()
  .max(20, "20 caractères au plus.")
  .transform((v) => v.replace(/\s+/g, "").replace(/^(RNCP|RS)(?=\d)/i, ""))
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const grilleSchema = z
  .object({
    id: idSchema.optional(),
    // Version lue à l'ouverture de l'éditeur (contrôle de version, comme lib/version-contenu.ts)
    version: z.number().int().optional(),
    titre: z.string().trim().min(3, "Donnez un titre à la grille.").max(200, "200 caractères au plus."),
    // Mise en situation professionnelle
    description: texteFacultatif(4000),
    certificationType: z.enum(TYPES_CERTIFICATION),
    certificationCode: codeCertificationSchema,
    certificationIntitule: z.string().trim().min(3, "Écrivez l’intitulé de la certification.").max(300, "300 caractères au plus."),
    blocCode: texteFacultatif(20),
    blocIntitule: texteFacultatif(300),
    certificateurNom: texteFacultatif(200),
    certificateurSiret: siretSchema,
    mentionPied: texteFacultatif(1000),
    // Absent : barème par défaut (0, 1, 2, toutes les compétences validées)
    bareme: baremeSchema.optional(),
    competences: z.array(competenceGrilleSchema).min(1, "Au moins une compétence.").max(30, "30 compétences au plus."),
  })
  .superRefine((g, ctx) => {
    if ((g.certificationType === "RNCP" || g.certificationType === "RS") && g.certificationCode && !/^\d{1,10}$/.test(g.certificationCode))
      ctx.addIssue({ code: "custom", path: ["certificationCode"], message: `Le numéro compte des chiffres seulement (ex.${FINE}: 12345).` });
    const bareme = g.bareme ?? BAREME_DEFAUT;
    const plafond = noteMax(bareme.echelle);
    const vus = new Map<string, number>();
    g.competences.forEach((c, i) => {
      const cle = c.code.toLocaleLowerCase("fr");
      if (vus.has(cle)) ctx.addIssue({ code: "custom", path: ["competences", i, "code"], message: "Ce code est déjà pris par une autre compétence." });
      else vus.set(cle, i);
      const max = plafond * c.criteres.length;
      if (c.seuil != null && c.seuil > max)
        ctx.addIssue({ code: "custom", path: ["competences", i, "seuil"], message: `Le seuil dépasse le maximum de ${max} points.` });
    });
    const d = bareme.decision;
    if (d.regle === "NOMBRE" && d.minimum > g.competences.length)
      ctx.addIssue({
        code: "custom",
        path: ["bareme", "decision", "minimum"],
        message: `La grille compte ${g.competences.length} ${g.competences.length > 1 ? "compétences" : "compétence"}.`,
      });
    const total = plafond * g.competences.reduce((n, c) => n + c.criteres.length, 0);
    if (d.regle === "TOTAL" && d.minimum > total)
      ctx.addIssue({ code: "custom", path: ["bareme", "decision", "minimum"], message: `La grille compte ${total} points au plus.` });
  });

export type EntreeGrille = z.input<typeof grilleSchema>;
export type GrilleValidee = z.output<typeof grilleSchema>;

// ---------- Instantané de la grille (copie figée sur l'épreuve) ----------

// Écrit par instantaneDepuisGrille (lib/qualiopi/jury/instantane.ts) à la première note d'un passage de l'épreuve ; le
// seuil de chaque compétence y est toujours résolu. `figeLe` : date ISO de la copie.
export const instantaneGrilleSchema = z.object({
  v: z.literal(1),
  grilleId: z.string(),
  grilleVersion: z.number().int(),
  titre: z.string(),
  description: z.string().nullable(),
  certification: z.object({ type: z.enum(TYPES_CERTIFICATION), code: z.string().nullable(), intitule: z.string() }),
  bloc: z.object({ code: z.string().nullable(), intitule: z.string().nullable() }),
  certificateur: z.object({ nom: z.string().nullable(), siret: z.string().nullable(), mentionPied: z.string().nullable() }),
  echelle: z.array(z.object({ valeur: valeurNoteSchema, libelle: z.string() })).min(1),
  // Absents des copies d'avant le barème réglable (baremeInstantane, lib/qualiopi/jury/instantane.ts). Facultatifs et sans
  // valeur par défaut : la copie relue garde l'empreinte de la copie signée.
  decision: regleDecisionSchema.optional(),
  objet: z.enum(OBJETS_EVALUES).optional(),
  competences: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      intitule: z.string(),
      seuil: z.number().int(),
      criteres: z.array(z.object({ id: z.string(), texte: z.string() })),
    }),
  ),
  figeLe: z.string(),
});

export type InstantaneGrille = z.infer<typeof instantaneGrilleSchema>;

// ---------- Notes ----------

// Auto-évaluation du candidat (PassageEpreuve.autoEvaluation) : { <id de critère>: note de l'échelle }
export const autoEvaluationSchema = z.record(z.string().min(1).max(40), valeurNoteSchema);
export type AutoEvaluation = z.infer<typeof autoEvaluationSchema>;
