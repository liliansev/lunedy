"use server";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { modeleDe } from "@/lib/qualiopi/modeles";
import { lireQuestions } from "@/lib/qualiopi/resultats-questionnaires";
import { utilisateurReel } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { questionnaireSchema, TYPES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

// Questionnaires du pack Qualiopi (/admin/questionnaires) : création (depuis un modèle ou une page vide), enregistrement
// des questions, activation, suppression. Un seul questionnaire actif par type et par portée (une formation, ou toutes) :
// en activer un désactive l'autre, et la réponse le dit.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
type Desactives = { desactives: string[] };

const id = z.string().min(1).max(40);
const creerSchema = z.object({ type: z.enum(TYPES_QUESTIONNAIRE), formationId: id.nullable(), modele: z.boolean() });
const actifSchema = z.object({ id, actif: z.boolean() });
const idSchema = z.object({ id });

const REFUS = { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." } as const;

async function estAdmin() {
  return (await utilisateurReel())?.role === "ADMIN";
}

// Désactive les autres questionnaires actifs de même type et portée ; rend leurs titres.
async function desactiverLesAutres(tx: Prisma.TransactionClient, q: { id: string; type: (typeof TYPES_QUESTIONNAIRE)[number]; formationId: string | null }) {
  const autres = await tx.questionnaire.findMany({
    where: { id: { not: q.id }, type: q.type, formationId: q.formationId, actif: true },
    select: { id: true, titre: true },
  });
  if (autres.length) await tx.questionnaire.updateMany({ where: { id: { in: autres.map((a) => a.id) } }, data: { actif: false } });
  return autres.map((a) => a.titre);
}

async function formationExiste(formationId: string | null) {
  return formationId === null || (await prisma.formation.count({ where: { id: formationId } })) > 0;
}

// Depuis un modèle (lib/qualiopi/modeles.ts), actif s'il n'y en a pas d'autre de même type et portée ; depuis une page
// vide, une question à écrire et inactif.
export async function creerQuestionnaire(entree: z.input<typeof creerSchema>): Promise<Resultat<{ id: string; actif: boolean }>> {
  const v = creerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Valeurs invalides." };
  if (!(await estAdmin())) return REFUS;
  const { type, formationId, modele } = v.data;
  try {
    if (!(await formationExiste(formationId))) return { ok: false, erreur: "Cette formation n’existe plus. Rechargez la page." };
    const source = modele ? modeleDe(type) : null;
    const dejaActif = await prisma.questionnaire.count({ where: { type, formationId, actif: true } });
    const actif = Boolean(source) && dejaActif === 0;
    const cree = await prisma.questionnaire.create({
      data: {
        type,
        formationId,
        titre: source?.titre ?? "Nouveau questionnaire",
        introduction: source?.introduction ?? null,
        questions: source?.questions ?? [{ id: "question-1", type: "texte", intitule: "Votre question", obligatoire: false }],
        actif,
      },
      select: { id: true },
    });
    return { ok: true, donnees: { id: cree.id, actif } };
  } catch (erreur) {
    console.error("[questionnaires] questionnaire non créé", erreur);
    return { ok: false, erreur: "Le questionnaire n’a pas été créé. Réessayez dans un instant." };
  }
}

// Enregistre titre, introduction, portée, questions et état. Avec des réponses : le type et la portée ne changent plus,
// et un identifiant qu'une réponse passée désigne ne peut pas resservir à une question nouvelle.
export async function enregistrerQuestionnaire(entree: z.input<typeof questionnaireSchema>): Promise<Resultat<Desactives>> {
  const v = questionnaireSchema.safeParse(entree);
  if (!v.success) {
    const probleme = v.error.issues[0];
    const rang = probleme?.path[0] === "questions" && typeof probleme.path[1] === "number" ? `Question ${probleme.path[1] + 1}${FINE}: ` : "";
    return { ok: false, erreur: `${rang}${probleme?.message ?? "Valeurs invalides."}` };
  }
  if (!(await estAdmin())) return REFUS;
  const q = v.data;
  if (!q.id) return { ok: false, erreur: "Questionnaire introuvable. Rechargez la page." };
  const questionnaireId = q.id;
  try {
    const avant = await prisma.questionnaire.findUnique({
      where: { id: questionnaireId },
      select: { type: true, formationId: true, questions: true, _count: { select: { reponses: true } } },
    });
    if (!avant) return { ok: false, erreur: "Ce questionnaire n’existe plus. Rechargez la page." };
    if (q.type !== avant.type) return { ok: false, erreur: `Le type d’un questionnaire ne change pas${FINE}: créez-en un autre.` };
    const aDesReponses = avant._count.reponses > 0;
    if (aDesReponses && q.formationId !== avant.formationId) return { ok: false, erreur: `Ce questionnaire a des réponses${FINE}: sa portée ne change plus.` };
    if (!(await formationExiste(q.formationId))) return { ok: false, erreur: "Cette formation n’existe plus. Rechargez la page." };
    if (aDesReponses) {
      const anciens = new Set(lireQuestions(avant.questions).map((x) => x.id));
      const nouveaux = q.questions.filter((x) => !anciens.has(x.id)).map((x) => x.id);
      if (nouveaux.length) {
        const reponses = await prisma.reponseQuestionnaire.findMany({ where: { questionnaireId }, select: { reponses: true } });
        const utilises = new Set(reponses.flatMap((r) => (r.reponses && typeof r.reponses === "object" ? Object.keys(r.reponses) : [])));
        const repris = nouveaux.find((x) => utilises.has(x));
        if (repris)
          return {
            ok: false,
            erreur: `L’identifiant ${repris} désigne une question supprimée dans des réponses passées${FINE}: retirez cette question et ajoutez-en une nouvelle.`,
          };
      }
    }
    const desactives = await prisma.$transaction(async (tx) => {
      await tx.questionnaire.update({
        where: { id: questionnaireId },
        data: { titre: q.titre, introduction: q.introduction ?? null, formationId: q.formationId, questions: q.questions, actif: q.actif },
      });
      return q.actif ? desactiverLesAutres(tx, { id: questionnaireId, type: q.type, formationId: q.formationId }) : [];
    });
    return { ok: true, donnees: { desactives } };
  } catch (erreur) {
    console.error(`[questionnaires] questionnaire ${questionnaireId} non enregistré`, erreur);
    return { ok: false, erreur: "Le questionnaire n’a pas été enregistré. Réessayez dans un instant." };
  }
}

export async function basculerQuestionnaire(entree: z.input<typeof actifSchema>): Promise<Resultat<Desactives>> {
  const v = actifSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Valeurs invalides." };
  if (!(await estAdmin())) return REFUS;
  try {
    const q = await prisma.questionnaire.findUnique({ where: { id: v.data.id }, select: { id: true, type: true, formationId: true, questions: true } });
    if (!q) return { ok: false, erreur: "Ce questionnaire n’existe plus. Rechargez la page." };
    if (v.data.actif && !lireQuestions(q.questions).length)
      return { ok: false, erreur: `Ses questions sont illisibles${FINE}: ouvrez-le et enregistrez-le d’abord.` };
    const desactives = await prisma.$transaction(async (tx) => {
      await tx.questionnaire.update({ where: { id: q.id }, data: { actif: v.data.actif } });
      return v.data.actif ? desactiverLesAutres(tx, q) : [];
    });
    return { ok: true, donnees: { desactives } };
  } catch (erreur) {
    console.error(`[questionnaires] questionnaire ${v.data.id} non ${v.data.actif ? "activé" : "désactivé"}`, erreur);
    return { ok: false, erreur: "Le questionnaire n’a pas été mis à jour. Réessayez dans un instant." };
  }
}

// Refusée dès qu'une réponse existe (preuve pour l'audit) : il se désactive à la place.
export async function supprimerQuestionnaire(entree: z.input<typeof idSchema>): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Questionnaire invalide." };
  if (!(await estAdmin())) return REFUS;
  try {
    const { count } = await prisma.questionnaire.deleteMany({ where: { id: v.data.id, reponses: { none: {} } } });
    if (count) return { ok: true, donnees: null };
    const existe = await prisma.questionnaire.count({ where: { id: v.data.id } });
    return {
      ok: false,
      erreur: existe ? `Ce questionnaire a des réponses${FINE}: il ne se supprime pas, désactivez-le.` : "Ce questionnaire n’existe plus. Rechargez la page.",
    };
  } catch (erreur) {
    console.error(`[questionnaires] questionnaire ${v.data.id} non supprimé`, erreur);
    return { ok: false, erreur: "Le questionnaire n’a pas été supprimé. Réessayez dans un instant." };
  }
}
