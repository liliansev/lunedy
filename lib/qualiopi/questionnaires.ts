import "server-only";
import type { MomentReponse, TypeQuestionnaire } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { type QuestionQuestionnaire, questionsQuestionnaireSchema, type Reponses } from "@/lib/validations/qualiopi";

// Questionnaire d'un type pour une formation : le sien s'il en a un actif, sinon le commun (formationId vide) actif.
export async function questionnairePour(formationId: string, type: TypeQuestionnaire) {
  const candidats = await prisma.questionnaire.findMany({
    where: { type, actif: true, OR: [{ formationId }, { formationId: null }] },
    orderBy: { updatedAt: "desc" },
  });
  const choisi = candidats.find((q) => q.formationId === formationId) ?? candidats.find((q) => q.formationId === null);
  if (!choisi) return null;
  const questions = questionsQuestionnaireSchema.safeParse(choisi.questions);
  return questions.success ? { ...choisi, questions: questions.data } : null;
}

// Moments où un type se remplit : l'évaluation des acquis deux fois (entrée et sortie, mêmes questions), le reste une fois
export function momentsDe(type: TypeQuestionnaire): MomentReponse[] {
  return type === "EVALUATION" ? ["ENTREE", "SORTIE"] : ["UNIQUE"];
}

// Questions obligatoires sans réponse (identifiants), pour refuser un envoi incomplet
export function questionsManquantes(questions: QuestionQuestionnaire[], reponses: Reponses): string[] {
  return questions
    .filter((q) => q.obligatoire)
    .filter((q) => {
      const r = reponses[q.id];
      if (r === undefined) return true;
      if (typeof r === "string") return r.trim() === "";
      if (Array.isArray(r)) return r.length === 0;
      return false;
    })
    .map((q) => q.id);
}

// Réponses cohérentes avec les questions (échelle 1 à 5, index d'option existants, texte pour le texte)
export function reponsesValides(questions: QuestionQuestionnaire[], reponses: Reponses): boolean {
  const parId = new Map(questions.map((q) => [q.id, q]));
  return Object.entries(reponses).every(([id, r]) => {
    const q = parId.get(id);
    if (!q) return false;
    if (q.type === "echelle") return typeof r === "number" && r >= 1 && r <= 5;
    if (q.type === "texte") return typeof r === "string";
    const choix = Array.isArray(r) ? r : typeof r === "number" ? [r] : null;
    if (!choix || (!q.multiple && choix.length > 1)) return false;
    return choix.every((c) => c < q.options.length);
  });
}

// Évaluation des acquis : pourcentage de questions à choix notées (avec bonnes réponses) exactement bien répondues
export function scoreEvaluation(questions: QuestionQuestionnaire[], reponses: Reponses): number | null {
  const notees = questions.filter((q): q is Extract<QuestionQuestionnaire, { type: "choix" }> => q.type === "choix" && q.bonnes.length > 0);
  if (!notees.length) return null;
  const justes = notees.filter((q) => {
    const r = reponses[q.id];
    const choix = new Set(Array.isArray(r) ? r : typeof r === "number" ? [r] : []);
    return choix.size === q.bonnes.length && q.bonnes.every((b) => choix.has(b));
  }).length;
  return Math.round((justes / notees.length) * 1000) / 10;
}

// Satisfaction : moyenne des notes d'échelle (1 à 5), arrondie au dixième
export function noteSatisfaction(questions: QuestionQuestionnaire[], reponses: Reponses): number | null {
  const notes = questions
    .filter((q) => q.type === "echelle")
    .map((q) => reponses[q.id])
    .filter((r): r is number => typeof r === "number");
  if (!notes.length) return null;
  return Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 10) / 10;
}
