import { z } from "zod";

export { SEUIL_QUIZ } from "@/lib/lecon-bornes";

export const MAX_QUESTIONS = 50;
export const MAX_OPTIONS = 6;

export const questionQuizSchema = z
  .object({
    question: z.string().trim().min(1, "La question est vide.").max(500, "500 caractères au plus par question."),
    options: z
      .array(z.string().trim().min(1, "Une réponse est vide.").max(300, "300 caractères au plus par réponse."))
      .min(2, "Deux réponses au moins.")
      .max(MAX_OPTIONS, "Six réponses au plus."),
    // Index de la bonne réponse dans `options`
    bonne: z.number().int().min(0),
    explication: z.string().trim().max(1000, "1 000 caractères au plus pour l’explication.").optional(),
  })
  .refine((q) => q.bonne < q.options.length, { message: "La bonne réponse doit faire partie des réponses.", path: ["bonne"] });

// Contenu de Lecon.donnees pour une leçon de type QUIZ.
export const donneesQuizSchema = z.object({
  questions: z.array(questionQuizSchema).min(1, "Ajoutez au moins une question.").max(MAX_QUESTIONS, `${MAX_QUESTIONS} questions au plus.`),
});
export const enregistrerQuestionsSchema = donneesQuizSchema.extend({ id: z.string().min(1).max(40) });

export type QuestionQuiz = z.infer<typeof questionQuizSchema>;
export type DonneesQuiz = z.infer<typeof donneesQuizSchema>;

const leconId = z.string().min(1).max(40);
const version = z.string().min(1).max(64);
export const verifierReponseSchema = z.object({ leconId, version, index: z.number().int().min(0).max(49), choix: z.number().int().min(0).max(5) });
export const soumettreQuizSchema = z.object({ leconId, version, reponses: z.array(z.number().int().min(0).max(5)).min(1).max(50) });
