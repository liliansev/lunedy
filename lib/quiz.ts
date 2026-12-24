import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { donneesQuizSchema, type DonneesQuiz } from "@/lib/validations/quiz";

// Questions d'un quiz, lues dans Lecon.donnees et validées ; null si la leçon n'en a pas encore de valides.
export async function quizDeLecon(leconId: string): Promise<DonneesQuiz | null> {
  const lecon = await prisma.lecon.findUnique({ where: { id: leconId }, select: { type: true, donnees: true } });
  if (lecon?.type !== "QUIZ") return null;
  const lu = donneesQuizSchema.safeParse(lecon.donnees);
  return lu.success ? lu.data : null;
}

// Ce que reçoit le navigateur : les questions et les réponses proposées, jamais la bonne ni l'explication.
export function questionsPubliques(quiz: DonneesQuiz) {
  return quiz.questions.map(({ question, options }) => ({ question, options }));
}

// Version d'un quiz : l'élève la renvoie à chaque réponse. Si l'admin a changé les questions entre-temps,
// la correction se ferait sur d'autres questions : le serveur demande de recharger.
export function versionQuiz(quiz: DonneesQuiz) {
  return createHash("sha256").update(JSON.stringify(quiz)).digest("hex").slice(0, 16);
}

// Meilleure tentative réussie d'un élève (rappel en tête d'un quiz déjà validé), null s'il n'a jamais réussi.
// Le total est celui de la tentative : un quiz modifié depuis garde le score obtenu à l'époque.
export async function meilleurScore(userId: string, leconId: string): Promise<{ score: number; total: number } | null> {
  const tentatives = await prisma.tentativeQuiz.findMany({ where: { userId, leconId, reussie: true }, select: { score: true, reponses: true } });
  let meilleur: { score: number; total: number } | null = null;
  for (const t of tentatives) {
    const total = Array.isArray(t.reponses) ? t.reponses.length : 0;
    if (!total) continue;
    if (!meilleur || t.score / total > meilleur.score / meilleur.total) meilleur = { score: t.score, total };
  }
  return meilleur;
}
