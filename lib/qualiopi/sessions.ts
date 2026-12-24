import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { MomentReponse, TypeQuestionnaire } from "@/generated/prisma/enums";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import {
  attendusParCreneau,
  AUCUN_ATTENDU,
  type Conflit,
  conflitsDeSession,
  type FormateurAttendu,
  SELECTION_AFFECTES,
  versFormateurs,
} from "@/lib/qualiopi/affectations";
import { type Salle, SELECTION_LIVE_SALLES, SELECTION_SALLES, sallesAMontrer, sallesPourFormulaire } from "@/lib/qualiopi/salles";
import type { SalleCreneauInput } from "@/lib/validations/salles";
import { leconsComptees } from "@/lib/lecons-comptees";
import { enregistrerSignatureFormateur, type OrigineSignature, type ResultatSignature } from "@/lib/qualiopi/emargement";
import { absencesParInscription, type EtatAbsence, etatFormateurs, type FormateurCreneau, raisonNonAttendu } from "@/lib/qualiopi/emargement-regles";
import { type DetailHeures, heuresRealisees } from "@/lib/qualiopi/heures";
import { momentsDe } from "@/lib/qualiopi/questionnaires";
import { type QuestionQuestionnaire, questionsQuestionnaireSchema, reponsesSchema, TYPES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

// Sessions de formation côté admin (pack Qualiopi, branche claude/qualiopi) : lectures de la liste et de la page d'une
// session, écritures appelées par app/(admin)/admin/sessions/actions.ts (qui vérifient l'admin et valident par Zod).

export type EtatSession = "en_cours" | "a_venir" | "passee";

export function etatSession(s: { debut: Date; fin: Date }, maintenant = new Date()): EtatSession {
  if (s.debut > maintenant) return "a_venir";
  if (s.fin < maintenant) return "passee";
  return "en_cours";
}

// Activités journalisées sur la fiche du stagiaire (Activite.type)
export const ACTIVITE_INSCRIPTION = {
  ajoutee: "qualiopi.inscription.ajoutee",
  modifiee: "qualiopi.inscription.modifiee",
  retiree: "qualiopi.inscription.retiree",
} as const;
export const ACTIVITE_RELANCE = "qualiopi.relance";

// Questionnaires attendus d'un stagiaire d'une formation : un par type qui a un questionnaire actif (le sien ou le
// commun), deux pour l'évaluation des acquis (entrée et sortie).
type Attendus = { type: TypeQuestionnaire; moment: MomentReponse }[];

async function attendusParFormation(): Promise<(formationId: string) => Attendus> {
  const actifs = await prisma.questionnaire.findMany({ where: { actif: true }, select: { type: true, formationId: true } });
  const communs = new Set(actifs.filter((q) => q.formationId === null).map((q) => q.type));
  return (formationId) =>
    TYPES_QUESTIONNAIRE.filter((t) => communs.has(t) || actifs.some((q) => q.type === t && q.formationId === formationId)).flatMap((type) =>
      momentsDe(type).map((moment) => ({ type, moment })),
    );
}

// ---------- Liste ----------

export type SessionListe = {
  id: string;
  nom: string;
  debut: Date;
  fin: Date;
  modalite: "DISTANCIEL" | "PRESENTIEL" | "MIXTE";
  lieu: string | null;
  formation: { id: string; titre: string };
  inscrits: number;
  // Questionnaires remplis sur attendus (attendus = inscrits × questionnaires de la formation)
  remplis: number;
  attendus: number;
  etat: EtatSession;
};

export async function listeSessions(): Promise<SessionListe[]> {
  const maintenant = new Date();
  const [sessions, attendusDe, remplis] = await Promise.all([
    prisma.sessionFormation.findMany({
      orderBy: [{ debut: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        nom: true,
        debut: true,
        fin: true,
        modalite: true,
        lieu: true,
        formation: { select: { id: true, titre: true } },
        _count: { select: { inscriptions: true } },
      },
    }),
    attendusParFormation(),
    prisma.$queryRaw<{ sessionId: string; n: number }[]>`
      SELECT i."sessionId", COUNT(*)::int AS n
      FROM "ReponseQuestionnaire" r JOIN "Inscription" i ON i.id = r."inscriptionId"
      GROUP BY i."sessionId"`,
  ]);
  const remplisDe = new Map(remplis.map((r) => [r.sessionId, r.n]));
  return sessions.map((s) => {
    const attendus = s._count.inscriptions * attendusDe(s.formation.id).length;
    return {
      id: s.id,
      nom: s.nom,
      debut: s.debut,
      fin: s.fin,
      modalite: s.modalite,
      lieu: s.lieu,
      formation: s.formation,
      inscrits: s._count.inscriptions,
      remplis: Math.min(remplisDe.get(s.id) ?? 0, attendus),
      attendus,
      etat: etatSession(s, maintenant),
    };
  });
}

export function formationsChoix() {
  return prisma.formation.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true } });
}

// Lives proposés pour lier un créneau : ceux des 60 derniers jours et à venir, les plus proches d'abord
export async function livesChoix() {
  const depuis = new Date(Date.now() - 60 * 86_400_000);
  return prisma.evenement.findMany({
    where: { debut: { gte: depuis } },
    orderBy: { debut: "asc" },
    take: 100,
    select: { id: true, titre: true, debut: true, fin: true },
  });
}

// ---------- Page d'une session ----------

export type ReponseLue = {
  id: string;
  type: TypeQuestionnaire;
  moment: MomentReponse;
  questionnaireId: string;
  questionnaireTitre: string;
  questions: QuestionQuestionnaire[];
  reponses: Record<string, number | number[] | string>;
  score: number | null;
  note: number | null;
  createdAt: Date;
};

// Demande de signature en cours, sans ses fichiers
const SELECTION_SIGNATURE = {
  id: true,
  statut: true,
  modele: true,
  signataireNom: true,
  signataireEmail: true,
  envoyeLe: true,
  relanceLe: true,
  consulteLe: true,
  clientSigneLe: true,
  organismeSigneLe: true,
} satisfies Prisma.SignatureConventionSelect;
export type SignatureSession = Prisma.SignatureConventionGetPayload<{ select: typeof SELECTION_SIGNATURE }>;

export type StagiaireSession = {
  id: string;
  user: { id: string; name: string; email: string };
  statut: "INSCRIT" | "EN_COURS" | "TERMINEE" | "ABANDON";
  financement: "CPF" | "OPCO" | "FRANCE_TRAVAIL" | "ENTREPRISE" | "PERSONNEL" | "AUTRE";
  numeroDossier: string | null;
  entreprise: string | null;
  entreeLe: Date | null;
  sortieLe: Date | null;
  motifSortie: string | null;
  besoinsAdaptation: string | null;
  heuresSaisies: number | null;
  heures: DetailHeures | null;
  typeStagiaire: "SALARIE" | "APPRENTI" | "DEMANDEUR_EMPLOI" | "PARTICULIER" | "AUTRE" | null;
  tarifCentimes: number | null;
  entrepriseSiret: string | null;
  entrepriseAdresse: string | null;
  entrepriseContact: string | null;
  conventionEditeeLe: Date | null;
  signature: SignatureSession | null;
  convocationEnvoyeeLe: Date | null;
  progression: { terminees: number; total: number };
  derniereActivite: Date | null;
  accesActif: boolean;
  // Questionnaires attendus et remplis (pastilles)
  questionnaires: { type: TypeQuestionnaire; moment: MomentReponse; rempli: boolean }[];
  reponses: ReponseLue[];
  // Créneau signé → heure de signature
  signatures: Record<string, Date>;
  createdAt: Date;
};

export type CreneauSession = {
  id: string;
  debut: Date;
  fin: Date;
  intitule: string | null;
  evenement: { id: string; titre: string } | null;
  // Signatures des formateurs (`recueillie` : prise par l'administration), ceux qui restent, et si le compte y est
  signaturesFormateur: { id: string; nom: string; le: Date; recueillie: boolean }[];
  formateursRestants: FormateurCreneau[];
  formateursComplet: boolean;
  // Formateurs affectés à ce créneau (aucun : tous ceux de la session)
  formateurs: FormateurAttendu[];
  // Salles propres au créneau, telles que le formulaire les modifie
  sallesPropres: SalleCreneauInput[];
  // Salles à montrer : les siennes, sinon celles du live (le lien de la session est en tête de page)
  salles: Salle[];
  conflits: Conflit[];
  signatures: number;
  // Stagiaires non attendus (entrés après, sortis avant) et absences notées, par inscription
  nonAttendus: string[];
  absences: Record<string, { etat: EtatAbsence; motif: string }>;
};

export type RelanceLue = { id: string; userId: string; nom: string; createdAt: Date; par: string | null };

export async function detailSession(id: string) {
  const session = await prisma.sessionFormation.findUnique({
    where: { id },
    include: {
      formation: { select: { id: true, titre: true, slug: true } },
      formateurs: { orderBy: { user: { name: "asc" } }, select: { droit: true, user: { select: { id: true, name: true, email: true, role: true } } } },
      inscriptions: {
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          signatures: { select: { creneauId: true, signeLe: true } },
          conventions: { where: { active: true }, select: SELECTION_SIGNATURE },
          reponses: {
            select: {
              id: true,
              moment: true,
              reponses: true,
              score: true,
              note: true,
              createdAt: true,
              questionnaire: { select: { id: true, type: true, titre: true, questions: true } },
            },
          },
        },
      },
      creneaux: {
        orderBy: { debut: "asc" },
        include: {
          evenement: SELECTION_LIVE_SALLES,
          formateurs: SELECTION_AFFECTES,
          salles: SELECTION_SALLES,
          signaturesFormateur: { orderBy: { signeLe: "asc" }, select: { id: true, userId: true, nomSigne: true, signeLe: true, saisieParId: true } },
          absences: { select: { inscriptionId: true, justifiee: true, motif: true } },
          _count: { select: { signatures: true } },
        },
      },
    },
  });
  if (!session) return null;
  const ids = session.inscriptions.map((i) => i.userId);
  const maintenant = new Date();
  const [attendusDe, total, terminees, visites, temps, acces, heures, relances, formateursAttendus, conflits] = await Promise.all([
    attendusParFormation(),
    prisma.lecon.count({ where: leconsComptees({ formationId: session.formationId }) }),
    prisma.progression.groupBy({
      by: ["userId"],
      where: { userId: { in: ids }, statut: "TERMINEE", lecon: leconsComptees({ formationId: session.formationId }) },
      _count: { _all: true },
    }),
    prisma.visiteJour.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { jour: true } }),
    prisma.tempsLecon.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { updatedAt: true } }),
    prisma.acces.findMany({
      where: {
        userId: { in: ids },
        retireLe: null,
        OR: [{ fin: null }, { fin: { gt: maintenant } }],
        tag: { formations: { some: { id: session.formationId } } },
      },
      select: { userId: true },
    }),
    Promise.all(session.inscriptions.map((i) => heuresRealisees(i.id))),
    prisma.activite.findMany({
      where: { type: ACTIVITE_RELANCE, userId: { in: ids.length ? ids : ["-"] }, details: { path: ["sessionId"], equals: id } },
      orderBy: { createdAt: "desc" },
      select: { id: true, userId: true, createdAt: true, details: true, user: { select: { name: true } } },
    }),
    attendusParCreneau([id]),
    conflitsDeSession(id),
  ]);
  const termineesDe = new Map(terminees.map((t) => [t.userId, t._count._all]));
  const visiteDe = new Map(visites.map((v) => [v.userId, v._max.jour]));
  const tempsDe = new Map(temps.map((t) => [t.userId, t._max.updatedAt]));
  const avecAcces = new Set(acces.map((a) => a.userId));
  const attendus = attendusDe(session.formationId);

  const stagiaires: StagiaireSession[] = session.inscriptions.map((i, index) => {
    const reponses: ReponseLue[] = i.reponses.map((r) => {
      const questions = questionsQuestionnaireSchema.safeParse(r.questionnaire.questions);
      const lues = reponsesSchema.safeParse(r.reponses);
      return {
        id: r.id,
        type: r.questionnaire.type,
        moment: r.moment,
        questionnaireId: r.questionnaire.id,
        questionnaireTitre: r.questionnaire.titre,
        questions: questions.success ? questions.data : [],
        reponses: lues.success ? lues.data : {},
        score: r.score,
        note: r.note,
        createdAt: r.createdAt,
      };
    });
    // Dernière activité : la plus récente des visites (au jour près) et du temps passé sur une leçon
    const visite = visiteDe.get(i.userId) ?? null;
    const tempsLecon = tempsDe.get(i.userId) ?? null;
    const derniereActivite = visite && tempsLecon ? (visite > tempsLecon ? visite : tempsLecon) : (visite ?? tempsLecon);
    return {
      id: i.id,
      user: i.user,
      statut: i.statut,
      financement: i.financement,
      numeroDossier: i.numeroDossier,
      entreprise: i.entreprise,
      entreeLe: i.entreeLe,
      sortieLe: i.sortieLe,
      motifSortie: i.motifSortie,
      besoinsAdaptation: i.besoinsAdaptation,
      heuresSaisies: i.heuresRealisees,
      heures: heures[index] ?? null,
      typeStagiaire: i.typeStagiaire,
      tarifCentimes: i.tarifCentimes,
      entrepriseSiret: i.entrepriseSiret,
      entrepriseAdresse: i.entrepriseAdresse,
      entrepriseContact: i.entrepriseContact,
      conventionEditeeLe: i.conventionEditeeLe,
      signature: i.conventions[0] ?? null,
      convocationEnvoyeeLe: i.convocationEnvoyeeLe,
      progression: { terminees: termineesDe.get(i.userId) ?? 0, total },
      derniereActivite,
      accesActif: avecAcces.has(i.userId),
      questionnaires: attendus.map((a) => ({ ...a, rempli: reponses.some((r) => r.type === a.type && r.moment === a.moment) })),
      reponses,
      signatures: Object.fromEntries(i.signatures.map((s) => [s.creneauId, s.signeLe])),
      createdAt: i.createdAt,
    };
  });

  const creneaux: CreneauSession[] = session.creneaux.map((c) => {
    const { restants, complet } = etatFormateurs(formateursAttendus.get(c.id) ?? AUCUN_ATTENDU, c.signaturesFormateur);
    return {
      id: c.id,
      debut: c.debut,
      fin: c.fin,
      intitule: c.intitule,
      evenement: c.evenement ? { id: c.evenement.id, titre: c.evenement.titre } : null,
      signaturesFormateur: c.signaturesFormateur.map((f) => ({ id: f.id, nom: f.nomSigne, le: f.signeLe, recueillie: f.saisieParId !== null })),
      formateurs: versFormateurs(c.formateurs),
      sallesPropres: sallesPourFormulaire(c.salles),
      salles: sallesAMontrer(c, session),
      conflits: conflits.get(c.id) ?? [],
      formateursRestants: restants,
      formateursComplet: complet,
      signatures: c._count.signatures,
      nonAttendus: session.inscriptions.filter((i) => raisonNonAttendu(i, c)).map((i) => i.id),
      absences: absencesParInscription(c.absences),
    };
  });

  const relancesLues: RelanceLue[] = relances.map((r) => {
    const details = (r.details ?? {}) as { par?: unknown };
    return { id: r.id, userId: r.userId, nom: r.user.name, createdAt: r.createdAt, par: typeof details.par === "string" ? details.par : null };
  });

  return {
    id: session.id,
    nom: session.nom,
    debut: session.debut,
    fin: session.fin,
    modalite: session.modalite,
    lieu: session.lieu,
    dureeHeures: session.dureeHeures,
    formateurNom: session.formateurNom,
    formateurs: session.formateurs.map((f) => ({
      id: f.user.id,
      nom: f.user.name,
      email: f.user.email,
      admin: f.user.role === "ADMIN",
      referent: f.droit === "REFERENT",
    })),
    horaires: session.horaires,
    lienVisio: session.lienVisio,
    notes: session.notes,
    formation: session.formation,
    etat: etatSession(session, maintenant),
    stagiaires,
    creneaux,
    relances: relancesLues,
    attendus,
  };
}
export type DetailSession = NonNullable<Awaited<ReturnType<typeof detailSession>>>;

// ---------- Évaluations et satisfaction (calculées depuis les réponses lues) ----------

const moyenne = (valeurs: number[]) => (valeurs.length ? Math.round((valeurs.reduce((a, b) => a + b, 0) / valeurs.length) * 10) / 10 : null);

export function evaluationsDe(stagiaires: StagiaireSession[]) {
  const lignes = stagiaires.map((s) => {
    const entree = s.reponses.find((r) => r.type === "EVALUATION" && r.moment === "ENTREE")?.score ?? null;
    const sortie = s.reponses.find((r) => r.type === "EVALUATION" && r.moment === "SORTIE")?.score ?? null;
    return {
      inscriptionId: s.id,
      nom: s.user.name,
      entree,
      sortie,
      ecart: entree !== null && sortie !== null ? Math.round((sortie - entree) * 10) / 10 : null,
    };
  });
  // Les trois moyennes portent sur les mêmes stagiaires, sinon la progression contredit l'entrée et la sortie affichées
  // à côté. Tant que personne n'a fait les deux, chacune prend ce qui est rempli.
  const complets = lignes.filter((l) => l.ecart !== null);
  const retenus = complets.length ? complets : lignes;
  const moyenneEntree = moyenne(retenus.flatMap((l) => (l.entree === null ? [] : [l.entree])));
  const moyenneSortie = moyenne(retenus.flatMap((l) => (l.sortie === null ? [] : [l.sortie])));
  return {
    lignes,
    complets: complets.length,
    moyenneEntree,
    moyenneSortie,
    moyenneEcart: complets.length && moyenneEntree !== null && moyenneSortie !== null ? Math.round((moyenneSortie - moyenneEntree) * 10) / 10 : null,
  };
}

export type QuestionSatisfaction =
  | { id: string; type: "echelle"; intitule: string; moyenne: number | null; reponses: number }
  | { id: string; type: "texte"; intitule: string; textes: { nom: string; texte: string }[] }
  | { id: string; type: "choix"; intitule: string; options: { libelle: string; n: number }[]; reponses: number };

export type BlocSatisfaction = {
  type: "SATISFACTION_CHAUD" | "SATISFACTION_FROID";
  reponses: number;
  moyenne: number | null;
  questionnaires: { id: string; titre: string; questions: QuestionSatisfaction[] }[];
};

export function satisfactionDe(stagiaires: StagiaireSession[]): BlocSatisfaction[] {
  return (["SATISFACTION_CHAUD", "SATISFACTION_FROID"] as const).map((type) => {
    const toutes = stagiaires.flatMap((s) => s.reponses.filter((r) => r.type === type).map((r) => ({ ...r, nom: s.user.name })));
    const parQuestionnaire = new Map<string, typeof toutes>();
    for (const r of toutes) parQuestionnaire.set(r.questionnaireId, [...(parQuestionnaire.get(r.questionnaireId) ?? []), r]);
    const questionnaires = [...parQuestionnaire.values()].map((liste) => {
      const { questionnaireId, questionnaireTitre, questions } = liste[0]!;
      return {
        id: questionnaireId,
        titre: questionnaireTitre,
        questions: questions.map((q): QuestionSatisfaction => {
          const valeurs = liste.map((r) => ({ nom: r.nom, v: r.reponses[q.id] })).filter((x) => x.v !== undefined);
          if (q.type === "echelle") {
            const notes = valeurs.flatMap((x) => (typeof x.v === "number" ? [x.v] : []));
            return { id: q.id, type: "echelle", intitule: q.intitule, moyenne: moyenne(notes), reponses: notes.length };
          }
          if (q.type === "texte") {
            return {
              id: q.id,
              type: "texte",
              intitule: q.intitule,
              textes: valeurs.flatMap((x) => (typeof x.v === "string" && x.v.trim() ? [{ nom: x.nom, texte: x.v.trim() }] : [])),
            };
          }
          const choix = valeurs.flatMap((x) => (Array.isArray(x.v) ? x.v : typeof x.v === "number" ? [x.v] : []));
          return {
            id: q.id,
            type: "choix",
            intitule: q.intitule,
            options: q.options.map((libelle, i) => ({ libelle, n: choix.filter((c) => c === i).length })),
            reponses: valeurs.length,
          };
        }),
      };
    });
    return { type, reponses: toutes.length, moyenne: moyenne(toutes.flatMap((r) => (r.note === null ? [] : [r.note]))), questionnaires };
  });
}

// ---------- Écritures ----------

export type DonneesSession = {
  formationId: string;
  nom: string;
  debut: Date;
  fin: Date;
  modalite: "DISTANCIEL" | "PRESENTIEL" | "MIXTE";
  lieu: string | null;
  dureeHeures: number | null;
  formateurNom: string | null;
  horaires: string | null;
  lienVisio: string | null;
  notes: string | null;
  // Comptes formateurs confiés ; absent : les formateurs ne changent pas (l'appelant a vérifié leur rôle, formateursValides)
  formateursIds?: string[];
  // Parmi eux, ceux qui organisent la session (REFERENT) ; les autres sont intervenants
  referentsIds?: string[];
};

const versDroits = (ids: string[], referents: string[] = []) =>
  ids.map((userId) => ({ userId, droit: referents.includes(userId) ? ("REFERENT" as const) : ("INTERVENANT" as const) }));

export async function creerSession({ formateursIds, referentsIds, ...d }: DonneesSession) {
  return prisma.sessionFormation.create({
    data: { ...d, ...(formateursIds?.length ? { formateurs: { create: versDroits(formateursIds, referentsIds) } } : {}) },
    select: { id: true },
  });
}

// Un formateur retiré quitte aussi les créneaux et les salles de la session. Ses signatures déjà posées restent.
export async function modifierSession(id: string, { formateursIds, referentsIds, ...d }: DonneesSession) {
  return prisma.$transaction(async (tx) => {
    if (!(await tx.sessionFormation.count({ where: { id } }))) return false;
    await tx.sessionFormation.update({ where: { id }, data: d });
    if (formateursIds) {
      await tx.creneauFormateur.deleteMany({ where: { creneau: { sessionId: id }, userId: { notIn: formateursIds } } });
      await tx.lienReunion.updateMany({ where: { creneau: { sessionId: id }, formateurId: { notIn: formateursIds } }, data: { formateurId: null } });
      await tx.formateurSession.deleteMany({ where: { sessionId: id, userId: { notIn: formateursIds } } });
      for (const { userId, droit } of versDroits(formateursIds, referentsIds)) {
        // Sans `referentsIds` (page ouverte avant ce réglage), le droit déjà donné ne bouge pas
        await tx.formateurSession.upsert({
          where: { sessionId_userId: { sessionId: id, userId } },
          create: { sessionId: id, userId, droit },
          update: referentsIds ? { droit } : {},
        });
      }
    }
    return true;
  });
}

// Comptes à qui une session peut être confiée : les formateurs, puis l'équipe (un admin anime aussi), par nom
export function formateursChoix() {
  return prisma.user.findMany({
    where: { role: { in: ["FORMATEUR", "ADMIN"] }, ...SANS_APERCU },
    orderBy: [{ role: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true },
  });
}

// Garde, parmi des identifiants reçus, ceux qui sont encore des comptes FORMATEUR ou ADMIN ; null si l'un ne l'est plus
export async function formateursValides(ids: string[]) {
  const uniques = [...new Set(ids)];
  if (!uniques.length) return [];
  const trouves = await prisma.user.findMany({ where: { id: { in: uniques }, role: { in: ["FORMATEUR", "ADMIN"] } }, select: { id: true } });
  return trouves.length === uniques.length ? uniques : null;
}

// Ce que la suppression d'une session emporte (dit dans la confirmation), épreuves de jury comprises : leurs grilles
// partent en cascade, signées ou non (preuves de certification), la confirmation les compte à part.
export async function contenuSession(id: string) {
  const [inscrits, signatures, reponses, creneaux, epreuves, passages, grillesSignees] = await Promise.all([
    prisma.inscription.count({ where: { sessionId: id } }),
    prisma.signatureEmargement.count({ where: { creneau: { sessionId: id } } }),
    prisma.reponseQuestionnaire.count({ where: { inscription: { sessionId: id } } }),
    prisma.creneauEmargement.count({ where: { sessionId: id } }),
    prisma.epreuveCertification.count({ where: { sessionId: id } }),
    prisma.passageEpreuve.count({ where: { epreuve: { sessionId: id } } }),
    prisma.passageEpreuve.count({ where: { epreuve: { sessionId: id }, figeLe: { not: null } } }),
  ]);
  return { inscrits, signatures, reponses, creneaux, epreuves, passages, grillesSignees };
}

export async function supprimerSession(id: string) {
  const { count } = await prisma.sessionFormation.deleteMany({ where: { id } });
  return count > 0;
}

// Comptes proposés à l'ajout : élèves (ni l'équipe ni les comptes d'aperçu) par nom ou adresse, sans ceux déjà inscrits
// à la session, 12 au plus
export async function chercherComptes(sessionId: string, q: string) {
  const inscrits = await prisma.inscription.findMany({ where: { sessionId }, select: { userId: true } });
  const exclus = inscrits.map((i) => i.userId);
  return prisma.user.findMany({
    where: {
      role: "ELEVE",
      ...SANS_APERCU,
      id: exclus.length ? { notIn: exclus } : undefined,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: q ? { name: "asc" } : { createdAt: "desc" },
    take: 12,
    select: { id: true, name: true, email: true },
  });
}

// Inscrit des comptes existants (déjà inscrits ignorés) et journalise chaque inscription sur la fiche de l'élève
export async function inscrire(sessionId: string, userIds: string[], par: string) {
  return prisma.$transaction(async (tx) => {
    const session = await tx.sessionFormation.findUnique({ where: { id: sessionId }, select: { nom: true, formation: { select: { titre: true } } } });
    if (!session) return null;
    const existants = new Set(
      (await tx.inscription.findMany({ where: { sessionId, userId: { in: userIds } }, select: { userId: true } })).map((i) => i.userId),
    );
    const comptes = await tx.user.findMany({ where: { id: { in: userIds.filter((u) => !existants.has(u)) } }, select: { id: true } });
    for (const c of comptes) {
      const ins = await tx.inscription.create({ data: { sessionId, userId: c.id }, select: { id: true } });
      await tx.activite.create({
        data: {
          userId: c.id,
          type: ACTIVITE_INSCRIPTION.ajoutee,
          details: { sessionId, inscriptionId: ins.id, session: session.nom, formation: session.formation.titre, par },
        },
      });
    }
    return { ajoutes: comptes.length, deja: existants.size };
  });
}

export type DonneesInscription = {
  statut: StagiaireSession["statut"];
  financement: StagiaireSession["financement"];
  numeroDossier: string | null;
  entreprise: string | null;
  entreeLe: Date | null;
  sortieLe: Date | null;
  motifSortie: string | null;
  besoinsAdaptation: string | null;
  heuresRealisees: number | null;
  typeStagiaire: StagiaireSession["typeStagiaire"];
  tarifCentimes: number | null;
  entrepriseSiret: string | null;
  entrepriseAdresse: string | null;
  entrepriseContact: string | null;
};

const CHAMPS_JOURNAL = [
  "statut",
  "financement",
  "numeroDossier",
  "entreprise",
  "entreeLe",
  "sortieLe",
  "motifSortie",
  "besoinsAdaptation",
  "heuresRealisees",
  "typeStagiaire",
  "tarifCentimes",
  "entrepriseSiret",
  "entrepriseAdresse",
  "entrepriseContact",
] as const;

// Modifie une inscription et journalise les champs changés (avant, après)
export async function modifierInscription(id: string, d: DonneesInscription, par: string) {
  return prisma.$transaction(async (tx) => {
    const avant = await tx.inscription.findUnique({ where: { id } });
    if (!avant) return false;
    await tx.inscription.update({ where: { id }, data: d });
    const valeur = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));
    const changes = Object.fromEntries(
      CHAMPS_JOURNAL.filter((c) => JSON.stringify(valeur(avant[c])) !== JSON.stringify(valeur(d[c]))).map((c) => [
        c,
        { avant: valeur(avant[c]), apres: valeur(d[c]) },
      ]),
    );
    if (Object.keys(changes).length) {
      await tx.activite.create({
        data: { userId: avant.userId, type: ACTIVITE_INSCRIPTION.modifiee, details: { sessionId: avant.sessionId, inscriptionId: id, changes, par } },
      });
    }
    return true;
  });
}

// Ce que le retrait d'un stagiaire emporte (dit dans la confirmation) : ses passages d'épreuve de jury partent aussi,
// grilles signées comprises (`passagesGeles`).
export async function contenuInscription(id: string) {
  const [signatures, reponses, passages, passagesGeles, conventions] = await Promise.all([
    prisma.signatureEmargement.count({ where: { inscriptionId: id } }),
    prisma.reponseQuestionnaire.count({ where: { inscriptionId: id } }),
    prisma.passageEpreuve.count({ where: { inscriptionId: id } }),
    prisma.passageEpreuve.count({ where: { inscriptionId: id, figeLe: { not: null } } }),
    prisma.signatureConvention.count({ where: { inscriptionId: id, clientSigneLe: { not: null } } }),
  ]);
  return { signatures, reponses, passages, passagesGeles, conventions };
}

export async function retirerInscription(id: string, par: string) {
  return prisma.$transaction(async (tx) => {
    const ins = await tx.inscription.findUnique({
      where: { id },
      select: {
        userId: true,
        sessionId: true,
        session: { select: { nom: true } },
        _count: { select: { signatures: true, reponses: true, passages: true } },
        passages: { where: { figeLe: { not: null } }, select: { id: true, epreuveId: true, figeLe: true, decision: true, contenuEmpreinte: true } },
        conventions: {
          where: { clientSigneLe: { not: null } },
          select: { id: true, signataireNom: true, clientSigneLe: true, organismeSigneLe: true, originalEmpreinte: true, signeEmpreinte: true },
        },
      },
    });
    if (!ins) return null;
    await tx.inscription.delete({ where: { id } });
    await tx.activite.create({
      data: {
        userId: ins.userId,
        type: ACTIVITE_INSCRIPTION.retiree,
        details: {
          sessionId: ins.sessionId,
          inscriptionId: id,
          session: ins.session.nom,
          signatures: ins._count.signatures,
          reponses: ins._count.reponses,
          // Passages d'épreuve partis avec l'inscription ; les grilles signées gardent ici leur trace (date, décision, empreinte)
          passages: ins._count.passages,
          grillesSignees: ins.passages.map((p) => ({
            passageId: p.id,
            epreuveId: p.epreuveId,
            figeLe: p.figeLe?.toISOString() ?? null,
            decision: p.decision,
            contenuEmpreinte: p.contenuEmpreinte,
          })),
          conventionsSignees: ins.conventions.map((c) => ({
            signatureId: c.id,
            signataire: c.signataireNom,
            signeLe: c.clientSigneLe?.toISOString() ?? null,
            contresigneLe: c.organismeSigneLe?.toISOString() ?? null,
            originalEmpreinte: c.originalEmpreinte,
            signeEmpreinte: c.signeEmpreinte,
          })),
          par,
        },
      },
    });
    return { signatures: ins._count.signatures, reponses: ins._count.reponses, passages: ins._count.passages, passagesGeles: ins.passages.length };
  });
}

export type DonneesCreneau = {
  debut: Date;
  fin: Date;
  intitule: string | null;
  // Absents : inchangés (le live lié ne se règle que dans l'administration)
  evenementId?: string | null;
  formateursIds?: string[];
  salles?: SalleCreneauInput[];
};

export type IssueCreneau = { ok: true; id: string } | { ok: false; raison: "session" | "creneau" | "signe" | "formateurs" | "stagiaires" };

// Crée (sans `id`) ou modifie un créneau, avec ses formateurs et ses salles, d'un seul tenant. Formateurs et stagiaires
// doivent être ceux de la session. `horairesFiges` : refuse de déplacer un créneau déjà signé (un formateur référent ;
// l'administration, prévenue par le formulaire, peut corriger une erreur de saisie).
export async function ecrireCreneau(
  id: string | undefined,
  sessionId: string,
  { formateursIds: affectes, salles, ...d }: DonneesCreneau,
  { horairesFiges = false }: { horairesFiges?: boolean } = {},
): Promise<IssueCreneau> {
  // Qui anime une salle anime le créneau : il y est attendu, le signe, et ses conflits d'horaires se voient
  const formateursIds = affectes?.length ? [...new Set([...affectes, ...(salles ?? []).map((s) => s.formateurId).filter(Boolean)])] : affectes;
  return prisma.$transaction(async (tx): Promise<IssueCreneau> => {
    const session = await tx.sessionFormation.findUnique({
      where: { id: sessionId },
      select: { formateurs: { select: { userId: true } }, inscriptions: { select: { id: true } } },
    });
    if (!session) return { ok: false, raison: "session" };
    const confies = new Set(session.formateurs.map((f) => f.userId));
    const inscrits = new Set(session.inscriptions.map((i) => i.id));
    const animateurs = [...(formateursIds ?? []), ...(salles ?? []).map((s) => s.formateurId).filter(Boolean)];
    if (animateurs.some((f) => !confies.has(f))) return { ok: false, raison: "formateurs" };
    if (salles?.some((s) => s.inscriptions.some((i) => !inscrits.has(i)))) return { ok: false, raison: "stagiaires" };

    if (id) {
      const avant = await tx.creneauEmargement.findFirst({
        where: { id, sessionId },
        select: { debut: true, fin: true, _count: { select: { signatures: true, signaturesFormateur: true } } },
      });
      if (!avant) return { ok: false, raison: "creneau" };
      const deplace = avant.debut.getTime() !== d.debut.getTime() || avant.fin.getTime() !== d.fin.getTime();
      if (horairesFiges && deplace && (avant._count.signaturesFormateur || avant._count.signatures)) return { ok: false, raison: "signe" };
      await tx.creneauEmargement.update({ where: { id }, data: d });
    }
    const creneauId = id ?? (await tx.creneauEmargement.create({ data: { sessionId, ...d }, select: { id: true } })).id;

    if (formateursIds) {
      await tx.creneauFormateur.deleteMany({ where: { creneauId } });
      await tx.creneauFormateur.createMany({ data: [...new Set(formateursIds)].map((userId) => ({ creneauId, userId })) });
    }
    if (salles) {
      // Les salles gardées gardent leur identifiant : une page déjà ouverte y mène encore
      const connues = new Set((await tx.lienReunion.findMany({ where: { creneauId }, select: { id: true } })).map((s) => s.id));
      const gardees = salles.flatMap((s) => (s.id && connues.has(s.id) ? [s.id] : []));
      await tx.lienReunion.deleteMany({ where: { creneauId, id: { notIn: gardees } } });
      for (const [position, s] of salles.entries()) {
        const data = { libelle: s.libelle, url: s.url, position, formateurId: s.formateurId || null };
        const stagiaires = [...new Set(s.inscriptions)].map((i) => ({ id: i }));
        if (s.id && connues.has(s.id)) await tx.lienReunion.update({ where: { id: s.id }, data: { ...data, inscriptions: { set: stagiaires } } });
        else await tx.lienReunion.create({ data: { ...data, creneauId, inscriptions: { connect: stagiaires } } });
      }
    }
    return { ok: true, id: creneauId };
  });
}

export const ERREURS_CRENEAU: Record<Extract<IssueCreneau, { ok: false }>["raison"], string> = {
  session: "Cette session n’existe plus. Rechargez la page.",
  creneau: "Ce créneau n’existe plus. Rechargez la page.",
  signe: "Ce créneau est déjà signé : seule l’administration peut changer ses heures.",
  formateurs: "Un des formateurs choisis n’est plus dans la session. Rechargez la page.",
  stagiaires: "Un des stagiaires choisis n’est plus inscrit. Rechargez la page.",
};

export async function supprimerCreneau(id: string) {
  const c = await prisma.creneauEmargement.findUnique({ where: { id }, select: { _count: { select: { signatures: true, signaturesFormateur: true } } } });
  if (!c) return null;
  await prisma.creneauEmargement.delete({ where: { id } });
  return { signatures: c._count.signatures + c._count.signaturesFormateur };
}

// Suppression par un formateur référent : seulement un créneau de sa session que personne n'a signé
export async function supprimerCreneauNonSigne(id: string, sessionId: string) {
  const { count } = await prisma.creneauEmargement.deleteMany({ where: { id, sessionId, signaturesFormateur: { none: {} }, signatures: { none: {} } } });
  return count > 0;
}

// Signature d'un formateur recueillie par l'administration : au nom d'un formateur attendu (`formateurId`), sinon d'un
// intervenant sans compte (`nom`). Sans fenêtre : l'administration régularise après coup, et `saisieParId` le dit.
export async function signerFormateur(
  { creneauId, formateurId, nom, trace }: { creneauId: string; formateurId: string | null; nom: string; trace: string },
  admin: { id: string },
  origine: OrigineSignature,
): Promise<ResultatSignature> {
  const creneau = await prisma.creneauEmargement.findUnique({ where: { id: creneauId }, select: { sessionId: true } });
  if (!creneau) return { ok: false, erreur: "Ce créneau n’existe plus. Rechargez la page." };
  let nomSigne = nom;
  if (formateurId) {
    const attendus = (await attendusParCreneau([creneau.sessionId])).get(creneauId) ?? AUCUN_ATTENDU;
    const formateur = attendus.formateurs.find((f) => f.id === formateurId);
    if (!formateur) return { ok: false, erreur: "Ce formateur n’est plus attendu sur ce créneau. Rechargez la page." };
    nomSigne = formateur.nom;
  }
  return enregistrerSignatureFormateur({
    creneauId,
    userId: formateurId,
    nomSigne,
    trace,
    // L'admin qui anime et signe pour lui-même n'a pas recueilli la signature d'un autre
    saisieParId: formateurId === admin.id ? null : admin.id,
    ...origine,
  });
}
