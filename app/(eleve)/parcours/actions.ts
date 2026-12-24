"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { signer } from "@/lib/qualiopi/emargement";
import { QUESTION_ADAPTATION } from "@/lib/qualiopi/modeles";
import { cleEtapeQuestionnaire, parcoursInscription } from "@/lib/qualiopi/parcours";
import { momentsDe, noteSatisfaction, questionnairePour, questionsManquantes, reponsesValides, scoreEvaluation } from "@/lib/qualiopi/questionnaires";
import { exigerUtilisateur } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { repondreSchema, traceSignatureSchema } from "@/lib/validations/qualiopi";

// Actions de l'espace stagiaire (/parcours) : accepter le livret d'accueil et le règlement, répondre à un questionnaire,
// émarger un créneau. Chacune vérifie que l'inscription est à l'utilisateur et que l'étape est ouverte (lib/qualiopi/parcours.ts).

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const ECHEC = "L’envoi n’a pas abouti. Réessayez dans un instant.";
const INTROUVABLE = "Cette inscription est introuvable. Rechargez la page.";

const idSchema = z.string().min(1).max(40);
const accepterSchema = z.object({ inscriptionId: idSchema });
const emargerSchema = z.object({ inscriptionId: idSchema, creneauId: idSchema, trace: traceSignatureSchema });

export async function accepterReglement(entree: z.input<typeof accepterSchema>): Promise<Resultat<{ accepteLe: string }>> {
  const utilisateur = await exigerUtilisateur();
  const v = accepterSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: INTROUVABLE };
  try {
    const parcours = await parcoursInscription(utilisateur.id, v.data.inscriptionId);
    const etape = parcours?.etapes.find((e) => e.cle === "accueil");
    if (!parcours || !etape) return { ok: false, erreur: INTROUVABLE };
    if (etape.faiteLe) return { ok: true, donnees: { accepteLe: etape.faiteLe.toISOString() } };
    const accepteLe = new Date();
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.inscription.updateMany({ where: { id: parcours.id, reglementAccepteLe: null }, data: { reglementAccepteLe: accepteLe } });
      if (count) {
        await tx.activite.create({
          data: { userId: utilisateur.id, type: "qualiopi.reglement_accepte", details: { inscriptionId: parcours.id, sessionId: parcours.session.id } },
        });
      }
    });
    return { ok: true, donnees: { accepteLe: accepteLe.toISOString() } };
  } catch (erreur) {
    console.error(`[parcours] règlement non accepté (${utilisateur.id})`, erreur);
    return { ok: false, erreur: ECHEC };
  }
}

export type ResultatQuestionnaire = { score: number | null; note: number | null; scoreEntree: number | null };

export async function repondreQuestionnaire(entree: z.input<typeof repondreSchema>): Promise<Resultat<ResultatQuestionnaire>> {
  const utilisateur = await exigerUtilisateur();
  const v = repondreSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Certaines réponses ne sont pas valides. Vérifiez-les puis renvoyez." };
  const { inscriptionId, questionnaireId, moment, reponses } = v.data;
  try {
    const parcours = await parcoursInscription(utilisateur.id, inscriptionId);
    if (!parcours) return { ok: false, erreur: INTROUVABLE };
    const lu = await prisma.questionnaire.findUnique({ where: { id: questionnaireId }, select: { type: true } });
    if (!lu || !momentsDe(lu.type).includes(moment)) return { ok: false, erreur: "Ce questionnaire n’est plus proposé. Rechargez la page." };
    const questionnaire = await questionnairePour(parcours.formation.id, lu.type);
    if (!questionnaire || questionnaire.id !== questionnaireId) return { ok: false, erreur: "Ce questionnaire a changé entre-temps. Rechargez la page." };
    const cle = cleEtapeQuestionnaire(lu.type, moment);
    const etape = parcours.etapes.find((e) => e.cle === cle);
    if (!etape) return { ok: false, erreur: "Ce questionnaire n’est pas dans votre parcours." };
    if (etape.etat === "faite") return { ok: false, erreur: "Vous avez déjà répondu à ce questionnaire." };
    if (etape.etat === "fermee") return { ok: false, erreur: "Ce questionnaire n’est pas encore ouvert." };
    // Les réponses vides (texte non rempli) ne s'enregistrent pas
    const remplies = Object.fromEntries(
      Object.entries(reponses).filter(([, r]) => (typeof r === "string" ? r.trim() !== "" : !Array.isArray(r) || r.length > 0)),
    );
    if (!reponsesValides(questionnaire.questions, remplies))
      return { ok: false, erreur: "Certaines réponses ne correspondent pas aux questions. Rechargez la page." };
    const manquantes = questionsManquantes(questionnaire.questions, remplies);
    if (manquantes.length)
      return { ok: false, erreur: `Répondez aux questions obligatoires (${manquantes.length}${FINE}manquante${manquantes.length > 1 ? "s" : ""}).` };

    const score = lu.type === "EVALUATION" ? scoreEvaluation(questionnaire.questions, remplies) : null;
    const note = lu.type === "SATISFACTION_CHAUD" || lu.type === "SATISFACTION_FROID" ? noteSatisfaction(questionnaire.questions, remplies) : null;
    const adaptation = lu.type === "BESOINS" && typeof remplies[QUESTION_ADAPTATION] === "string" ? (remplies[QUESTION_ADAPTATION] as string).trim() : "";

    await prisma.$transaction(async (tx) => {
      await tx.reponseQuestionnaire.create({ data: { questionnaireId, inscriptionId: parcours.id, moment, reponses: remplies, score, note } });
      const inscription = await tx.inscription.findUniqueOrThrow({
        where: { id: parcours.id },
        select: { statut: true, entreeLe: true, besoinsAdaptation: true },
      });
      const besoins = adaptation
        ? inscription.besoinsAdaptation?.trim()
          ? `${inscription.besoinsAdaptation.trim()}\n\nDéclaré par le stagiaire${FINE}: ${adaptation}`
          : adaptation
        : undefined;
      await tx.inscription.update({
        where: { id: parcours.id },
        data: {
          // Premier questionnaire rempli : le stagiaire entre en formation
          statut: inscription.statut === "INSCRIT" ? "EN_COURS" : undefined,
          entreeLe: inscription.entreeLe ? undefined : new Date(),
          besoinsAdaptation: besoins?.slice(0, 2000),
        },
      });
      await tx.activite.create({
        data: {
          userId: utilisateur.id,
          type: "qualiopi.questionnaire",
          details: { inscriptionId: parcours.id, sessionId: parcours.session.id, questionnaireId, type: lu.type, moment, score, note },
        },
      });
    });

    // Score d'entrée, pour montrer la progression : la réponse est déjà enregistrée, un échec de lecture ne l'annule pas
    const entreeFaite =
      lu.type === "EVALUATION" && moment === "SORTIE"
        ? await prisma.reponseQuestionnaire
            .findFirst({ where: { inscriptionId: parcours.id, moment: "ENTREE", questionnaire: { type: "EVALUATION" } }, select: { score: true } })
            .catch((erreur: unknown) => {
              console.error(`[parcours] score d'entrée illisible (${parcours.id})`, erreur);
              return null;
            })
        : null;
    return { ok: true, donnees: { score, note, scoreEntree: entreeFaite?.score ?? null } };
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")
      return { ok: false, erreur: "Vous avez déjà répondu à ce questionnaire." };
    console.error(`[parcours] réponse non enregistrée (${utilisateur.id}, ${questionnaireId})`, erreur);
    return { ok: false, erreur: ECHEC };
  }
}

// Adresse IP du navigateur : X-Real-IP, posée par le proxy de Coolify (Traefik), sinon la dernière de X-Forwarded-For,
// ajoutée par le proxy (les premières peuvent venir du navigateur et se falsifier)
async function origine() {
  const h = await headers();
  const ip = h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
  return { ip, userAgent: h.get("user-agent") };
}

export async function signerEmargement(entree: z.input<typeof emargerSchema>): Promise<Resultat<{ signeLe: string }>> {
  const utilisateur = await exigerUtilisateur();
  const v = emargerSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues.find((i) => i.path[0] === "trace")?.message ?? INTROUVABLE };
  try {
    const inscription = await prisma.inscription.findFirst({ where: { id: v.data.inscriptionId, userId: utilisateur.id }, select: { id: true } });
    if (!inscription) return { ok: false, erreur: INTROUVABLE };
    const r = await signer({ creneauId: v.data.creneauId, inscriptionId: inscription.id, trace: v.data.trace, ...(await origine()) });
    return r.ok ? { ok: true, donnees: { signeLe: r.signeLe.toISOString() } } : r;
  } catch (erreur) {
    console.error(`[parcours] émargement non enregistré (${utilisateur.id}, ${v.data.creneauId})`, erreur);
    return { ok: false, erreur: "La signature n’a pas été enregistrée. Réessayez dans un instant." };
  }
}
