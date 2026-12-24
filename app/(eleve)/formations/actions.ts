"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettreQuizEchoue } from "@/lib/declencheurs-automatisations";
import { peutSuivreLecon } from "@/lib/formation";
import { marquerTerminee } from "@/lib/progression";
import { atelierDeLecon } from "@/lib/atelier";
import { checklistDeLecon } from "@/lib/checklist";
import { quizDeLecon, versionQuiz } from "@/lib/quiz";
import { utilisateurCourant } from "@/lib/session";
import { enregistrerChecklistSchema } from "@/lib/validations/checklist";
import { SEUIL_QUIZ, soumettreQuizSchema, verifierReponseSchema } from "@/lib/validations/quiz";

const positionSchema = z.object({ leconId: z.string().min(1).max(40), secondes: z.number().int().min(0).max(86_400) });
const leconSchema = z.object({ leconId: z.string().min(1).max(40) });

type Resultat<T = undefined> = (T extends undefined ? { ok: true } : { ok: true; donnees: T }) | { ok: false; erreur: string };

async function verifier(leconId: string) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false as const, erreur: "Votre session a expiré. Reconnectez-vous." };
  const lecon = await peutSuivreLecon(utilisateur, leconId);
  if (!lecon) return { ok: false as const, erreur: "Cette leçon n’est pas accessible." };
  return { ok: true as const, utilisateur, lecon };
}

// Mémorise où l'élève en est dans la vidéo, pour reprendre à la seconde près.
export async function enregistrerPosition(entree: z.infer<typeof positionSchema>): Promise<Resultat> {
  const { leconId, secondes } = positionSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  await prisma.progression.upsert({
    where: { userId_leconId: { userId: v.utilisateur.id, leconId } },
    create: { userId: v.utilisateur.id, leconId, positionSecondes: secondes },
    update: { positionSecondes: secondes },
  });
  return { ok: true };
}

export async function terminerLecon(entree: z.infer<typeof leconSchema>): Promise<Resultat> {
  const { leconId } = leconSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  // Un jalon se valide seul, un quiz par son score : jamais à la main.
  if (v.lecon.type === "JALON") return { ok: false, erreur: "Ce jalon se valide quand toutes les leçons du module sont terminées." };
  if (v.lecon.type === "QUIZ" && (await quizDeLecon(leconId))) return { ok: false, erreur: "Ce quiz se valide en obtenant au moins 70 % de bonnes réponses." };
  if (v.lecon.type === "CHECKLIST" && (await checklistDeLecon(leconId))) return { ok: false, erreur: "Cette check-list se valide quand tout est coché." };
  if (v.lecon.type === "ATELIER" && (await atelierDeLecon(leconId))) return { ok: false, erreur: "Cet atelier se valide au dépôt de votre livrable." };
  await marquerTerminee(v.utilisateur.id, { id: leconId, moduleId: v.lecon.moduleId });
  return { ok: true };
}

// ——— Quiz : la correction reste côté serveur, le navigateur ne connaît pas les bonnes réponses.

const QUIZ_CHANGE = { ok: false as const, erreur: "Ce quiz vient d’être modifié. Rechargez la page pour le reprendre." };

export async function verifierReponse(
  entree: z.infer<typeof verifierReponseSchema>,
): Promise<Resultat<{ juste: boolean; bonne: number; explication: string | null }>> {
  const { leconId, version, index, choix } = verifierReponseSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  const quiz = await quizDeLecon(leconId);
  const question = quiz && versionQuiz(quiz) === version ? quiz.questions[index] : undefined;
  if (!question) return QUIZ_CHANGE;
  return { ok: true, donnees: { juste: choix === question.bonne, bonne: question.bonne, explication: question.explication ?? null } };
}

export async function soumettreQuiz(
  entree: z.infer<typeof soumettreQuizSchema>,
): Promise<Resultat<{ score: number; total: number; pourcentage: number; reussi: boolean }>> {
  const { leconId, version, reponses } = soumettreQuizSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  const quiz = await quizDeLecon(leconId);
  if (!quiz || versionQuiz(quiz) !== version || reponses.length !== quiz.questions.length) return QUIZ_CHANGE;

  const score = quiz.questions.filter((q, i) => reponses[i] === q.bonne).length;
  const total = quiz.questions.length;
  const pourcentage = Math.round((score / total) * 100);
  const reussi = pourcentage >= SEUIL_QUIZ;
  const userId = v.utilisateur.id;
  // Un essai raté déclenche les automatisations « quiz échoué » (lib/declencheurs-automatisations.ts) avec le nombre
  // d'essais ratés, celui-ci compris : écrites avec la tentative (leur échec ne l'annule pas), appliquées après la
  // réponse. Deux envois simultanés passent l'un après l'autre (verrou) : le second compte le premier.
  const evenements = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`quiz:${userId}:${leconId}`}))`;
    await tx.tentativeQuiz.create({ data: { userId, leconId, score, reussie: reussi, reponses } });
    await tx.activite.create({ data: { userId, type: "quiz.tente", details: { leconId, score, total, reussi } } });
    return reussi ? [] : emettreQuizEchoue(tx, { userId, leconId });
  });
  appliquerApresLaReponse(evenements, "quiz");
  if (reussi) await marquerTerminee(userId, { id: leconId, moduleId: v.lecon.moduleId });
  return { ok: true, donnees: { score, total, pourcentage, reussi } };
}

// ——— Check-list : tout cocher valide la leçon, décocher la rouvre (et le jalon du module avec).

export async function enregistrerChecklist(entree: z.infer<typeof enregistrerChecklistSchema>): Promise<Resultat<{ terminee: boolean }>> {
  const { leconId, coches } = enregistrerChecklistSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  const checklist = await checklistDeLecon(leconId);
  if (!checklist) return { ok: false, erreur: "Cette check-list a changé. Rechargez la page." };
  // Une étape supprimée entre-temps ne compte plus ; l'ordre suit celui de la liste.
  const cochees = new Set(coches);
  const valides = checklist.elements.filter((e) => cochees.has(e.id)).map((e) => e.id);
  const terminee = valides.length === checklist.elements.length;
  const userId = v.utilisateur.id;

  await prisma.progression.upsert({
    where: { userId_leconId: { userId, leconId } },
    create: { userId, leconId, etat: { coches: valides } },
    update: { etat: { coches: valides } },
  });
  if (terminee) {
    await marquerTerminee(userId, { id: leconId, moduleId: v.lecon.moduleId });
  } else {
    await prisma.$transaction([
      prisma.progression.updateMany({ where: { userId, leconId, statut: "TERMINEE" }, data: { statut: "EN_COURS", termineeLe: null } }),
      prisma.progression.deleteMany({ where: { userId, lecon: { moduleId: v.lecon.moduleId, type: "JALON" } } }),
    ]);
  }
  return { ok: true, donnees: { terminee } };
}

export async function reprendreLecon(entree: z.infer<typeof leconSchema>): Promise<Resultat> {
  const { leconId } = leconSchema.parse(entree);
  const v = await verifier(leconId);
  if (!v.ok) return { ok: false, erreur: v.erreur };
  if (v.lecon.type === "JALON") return { ok: false, erreur: "Ce jalon suit l’état de son module." };
  await prisma.$transaction([
    prisma.progression.updateMany({ where: { userId: v.utilisateur.id, leconId }, data: { statut: "EN_COURS", termineeLe: null } }),
    // Le module n'est plus fini : son jalon non plus.
    prisma.progression.deleteMany({ where: { userId: v.utilisateur.id, lecon: { moduleId: v.lecon.moduleId, type: "JALON" } } }),
  ]);
  return { ok: true };
}
