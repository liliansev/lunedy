import "server-only";
import { prisma } from "@/lib/db";
import { momentDuJour, partiesParis } from "@/lib/heure-paris";
import { attendusParCreneau } from "@/lib/qualiopi/affectations";
import { type DetailHeures, heuresRealisees } from "@/lib/qualiopi/heures";
import { lireReglagesQualiopi, manquesOrganisme } from "@/lib/qualiopi/organisme";
import { type FicheFormation, lireFiche, type Organisme } from "@/lib/validations/qualiopi";
import { jourDate } from "./format";

// Lectures des documents Qualiopi : tout ce qu'un document d'une inscription ou d'une session affiche, en une fois.

const SELECT_INSCRIPTION = {
  id: true,
  userId: true,
  statut: true,
  financement: true,
  numeroDossier: true,
  entreprise: true,
  entreeLe: true,
  sortieLe: true,
  motifSortie: true,
  besoinsAdaptation: true,
  heuresRealisees: true,
  reglementAccepteLe: true,
  froidEnvoyeLe: true,
  typeStagiaire: true,
  tarifCentimes: true,
  entrepriseSiret: true,
  entrepriseAdresse: true,
  entrepriseContact: true,
  conventionEditeeLe: true,
  convocationEnvoyeeLe: true,
  createdAt: true,
  user: { select: { name: true, email: true } },
  session: {
    select: {
      id: true,
      nom: true,
      debut: true,
      fin: true,
      modalite: true,
      lieu: true,
      dureeHeures: true,
      formateurNom: true,
      horaires: true,
      lienVisio: true,
      _count: { select: { inscriptions: true } },
      formation: {
        select: {
          id: true,
          titre: true,
          fiche: true,
          // Programme des conventions et convocations : modules qui ont au moins une leçon publiée, dans l'ordre
          modules: {
            where: { lecons: { some: { statut: "PUBLIEE" } } },
            orderBy: { position: "asc" },
            select: { titre: true },
          },
        },
      },
    },
  },
} as const;

export type ContexteInscription = {
  organisme: Organisme;
  manques: string[];
  inscription: NonNullable<Awaited<ReturnType<typeof lireInscription>>>;
  fiche: FicheFormation;
  heures: DetailHeures;
  // Dates retenues pour la réalisation : entrée et sortie du stagiaire, sinon début et fin de la session
  du: Date;
  au: Date;
};

function lireInscription(id: string) {
  return prisma.inscription.findUnique({ where: { id }, select: SELECT_INSCRIPTION });
}

export async function contexteInscription(id: string): Promise<ContexteInscription | null> {
  const [inscription, reglages] = await Promise.all([lireInscription(id), lireReglagesQualiopi()]);
  if (!inscription) return null;
  const heures = await heuresRealisees(id);
  if (!heures) return null;
  return {
    organisme: reglages.organisme,
    manques: manquesOrganisme(reglages.organisme),
    inscription,
    fiche: lireFiche(inscription.session.formation.fiche),
    heures,
    du: inscription.entreeLe ?? inscription.session.debut,
    au: inscription.sortieLe ?? inscription.session.fin,
  };
}

// Évaluation des acquis d'une inscription : dernier score à l'entrée et à la sortie (questionnaire EVALUATION)
export async function evaluationAcquis(inscriptionId: string) {
  const reponses = await prisma.reponseQuestionnaire.findMany({
    where: { inscriptionId, questionnaire: { type: "EVALUATION" } },
    orderBy: { createdAt: "asc" },
    select: { moment: true, score: true, createdAt: true, questionnaire: { select: { titre: true } } },
  });
  const entree = reponses.findLast((r) => r.moment === "ENTREE") ?? null;
  const sortie = reponses.findLast((r) => r.moment === "SORTIE") ?? null;
  return { entree, sortie };
}

// ---------- Relevé de réalisation : activité par jour de Paris pendant la session ----------

export type JourReleve = {
  jour: Date;
  secondes: number;
  // Leçons de la formation où du temps a été passé ce jour-là, avec leur temps
  lecons: { titre: string; module: string; secondes: number }[];
  terminees: string[];
  quiz: { titre: string; score: number; reussie: boolean; heure: Date }[];
  signatures: { intitule: string; debut: Date; fin: Date; signeLe: Date; empreinte: string }[];
};

export async function activiteParJour(ctx: ContexteInscription): Promise<JourReleve[]> {
  const { inscription } = ctx;
  const { session } = inscription;
  const debut = jourDate(session.debut);
  const fin = jourDate(session.fin);
  const userId = inscription.userId;
  const formationId = session.formation.id;
  // Bornes en instants : du début du premier jour de Paris au lendemain du dernier (marge d'un jour, filtrée ensuite)
  const depuis = new Date(debut.getTime() - 86_400_000);
  const jusqua = new Date(fin.getTime() + 2 * 86_400_000);
  const dansFormation = { module: { formationId } };

  const [temps, terminees, tentatives, signatures] = await Promise.all([
    prisma.tempsLecon.findMany({
      where: { userId, jour: { gte: debut, lte: fin }, lecon: dansFormation },
      orderBy: [{ jour: "asc" }, { secondes: "desc" }],
      select: { jour: true, secondes: true, lecon: { select: { titre: true, module: { select: { titre: true } } } } },
    }),
    prisma.progression.findMany({
      where: { userId, statut: "TERMINEE", termineeLe: { gte: depuis, lt: jusqua }, lecon: dansFormation },
      orderBy: { termineeLe: "asc" },
      select: { termineeLe: true, lecon: { select: { titre: true } } },
    }),
    prisma.tentativeQuiz.findMany({
      where: { userId, createdAt: { gte: depuis, lt: jusqua }, lecon: dansFormation },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, score: true, reussie: true, lecon: { select: { titre: true } } },
    }),
    prisma.signatureEmargement.findMany({
      where: { inscriptionId: inscription.id },
      orderBy: { signeLe: "asc" },
      select: { signeLe: true, empreinte: true, creneau: { select: { intitule: true, debut: true, fin: true } } },
    }),
  ]);

  const jours = new Map<number, JourReleve>();
  const pour = (jour: Date) => {
    const cle = jour.getTime();
    let j = jours.get(cle);
    if (!j) {
      j = { jour, secondes: 0, lecons: [], terminees: [], quiz: [], signatures: [] };
      jours.set(cle, j);
    }
    return j;
  };
  const dansSession = (jour: Date) => jour >= debut && jour <= fin;

  for (const t of temps) {
    if (t.secondes <= 0) continue;
    const j = pour(t.jour);
    j.secondes += t.secondes;
    j.lecons.push({ titre: t.lecon.titre, module: t.lecon.module.titre, secondes: t.secondes });
  }
  for (const p of terminees) {
    const jour = jourDate(p.termineeLe!);
    if (dansSession(jour)) pour(jour).terminees.push(p.lecon.titre);
  }
  for (const q of tentatives) {
    const jour = jourDate(q.createdAt);
    if (dansSession(jour)) pour(jour).quiz.push({ titre: q.lecon.titre, score: q.score, reussie: q.reussie, heure: q.createdAt });
  }
  // Les signatures comptent quel que soit le jour (un créneau appartient à la session)
  for (const s of signatures) {
    pour(jourDate(s.signeLe)).signatures.push({
      intitule: s.creneau.intitule ?? momentDuJour(partiesParis(s.creneau.debut).heure, partiesParis(s.creneau.fin).heure),
      debut: s.creneau.debut,
      fin: s.creneau.fin,
      signeLe: s.signeLe,
      empreinte: s.empreinte,
    });
  }
  return [...jours.values()].toSorted((a, b) => a.jour.getTime() - b.jour.getTime());
}

// ---------- Session : émargement et dossier d'audit ----------

export async function contexteSession(id: string) {
  const [session, reglages, attendus] = await Promise.all([
    prisma.sessionFormation.findUnique({
      where: { id },
      select: {
        id: true,
        nom: true,
        debut: true,
        fin: true,
        modalite: true,
        lieu: true,
        dureeHeures: true,
        formateurNom: true,
        formation: { select: { id: true, titre: true } },
        inscriptions: {
          orderBy: { user: { name: "asc" } },
          select: { id: true, statut: true, entreeLe: true, sortieLe: true, user: { select: { name: true, email: true } } },
        },
        creneaux: {
          orderBy: { debut: "asc" },
          select: {
            id: true,
            debut: true,
            fin: true,
            intitule: true,
            signaturesFormateur: {
              orderBy: { signeLe: "asc" },
              select: { id: true, userId: true, nomSigne: true, trace: true, signeLe: true, empreinte: true },
            },
            absences: { select: { inscriptionId: true, justifiee: true, motif: true } },
            evenement: { select: { titre: true } },
            signatures: { select: { inscriptionId: true, trace: true, signeLe: true, empreinte: true, mode: true } },
          },
        },
      },
    }),
    lireReglagesQualiopi(),
    attendusParCreneau([id]),
  ]);
  if (!session) return null;
  return { session, attendus, organisme: reglages.organisme, manques: manquesOrganisme(reglages.organisme) };
}
export type ContexteSession = NonNullable<Awaited<ReturnType<typeof contexteSession>>>;
