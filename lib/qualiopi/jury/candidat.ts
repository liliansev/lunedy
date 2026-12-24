import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { DecisionJury, ModaliteEpreuve, StatutPassage } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { traceSuffisant } from "@/lib/qualiopi/emargement-regles";
import { ACTIVITE_JURY } from "@/lib/qualiopi/jury/activites";
import { type Bareme, calculerGrille, dansEchelle, estValeurNote, type ResultatGrille, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { empreinteSignatureJury } from "@/lib/qualiopi/jury/empreintes";
import {
  baremeInstantane,
  instantaneDepuisGrille,
  libelleCertification,
  lireAutoEvaluation,
  lireInstantane,
  SELECTION_GRILLE_SOURCE,
} from "@/lib/qualiopi/jury/instantane";
import { assurerInstantane } from "@/lib/qualiopi/jury/instantane-ecriture";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { FINE } from "@/lib/typographie";
import type { AutoEvaluation, InstantaneGrille } from "@/lib/validations/jury";

// Côté candidat d'une épreuve de certification (espace /parcours) : sa convocation, son auto-évaluation facultative sur la
// grille de l'épreuve (notes seulement), puis, une fois la grille gelée par la première signature d'un juré, son résultat
// et sa propre signature. Règle de confidentialité : avant le gel, aucune note du jury n'est lue pour le candidat (ni
// page, ni JSON de la page, ni PDF) ; `passageDuCandidat` ne lit les notes, la synthèse et les signatures des jurés
// qu'une fois `figeLe` posé. Toute écriture prend le verrou consultatif du passage (`jury:<id>`, le même que la notation
// et la réouverture), dans la même transaction que ses vérifications.

export type CompetenceCandidat = InstantaneGrille["competences"][number];

export type ResultatCandidat = {
  figeLe: Date;
  scoreTotal: number;
  scoreMax: number;
  competencesValidees: number;
  competencesTotal: number;
  decision: DecisionJury;
  // Score et état de chaque compétence, recalculés sur les notes scellées (mêmes valeurs qu'au gel)
  calcul: ResultatGrille;
  notes: Record<string, { valeur: ValeurNote | null; observation: string | null }>;
  synthese: string | null;
  jures: { nom: string; signeLe: Date | null }[];
};

export type PassageCandidat = {
  id: string;
  inscriptionId: string;
  statut: StatutPassage;
  debut: Date | null;
  fin: Date | null;
  reporteDepuis: Date | null;
  livrableRecuLe: Date | null;
  figeLe: Date | null;
  epreuve: {
    id: string;
    titre: string;
    modalite: ModaliteEpreuve;
    lieu: string | null;
    lienVisio: string | null;
    dureePresentationMin: number;
    dureeQuestionsMin: number;
  };
  certification: string;
  bloc: string | null;
  // Grille de l'épreuve : sa copie figée si elle existe, sinon la grille vivante convertie en mémoire (même forme)
  grille: { titre: string; description: string | null; competences: CompetenceCandidat[]; bareme: Bareme };
  autoEvaluation: AutoEvaluation;
  autoEvaluationLe: Date | null;
  // Seulement une fois la grille gelée
  resultat: ResultatCandidat | null;
  signature: { trace: string; signeLe: Date; empreinte: string | null } | null;
};

const SELECTION_PASSAGE = {
  id: true,
  inscriptionId: true,
  statut: true,
  debut: true,
  fin: true,
  reporteDepuis: true,
  livrableRecuLe: true,
  autoEvaluation: true,
  autoEvaluationLe: true,
  figeLe: true,
  scoreTotal: true,
  scoreMax: true,
  competencesValidees: true,
  competencesTotal: true,
  decision: true,
  candidatTrace: true,
  candidatSigneLe: true,
  candidatEmpreinte: true,
  epreuve: {
    select: {
      id: true,
      intitule: true,
      modalite: true,
      lieu: true,
      lienVisio: true,
      dureePresentationMin: true,
      dureeQuestionsMin: true,
      instantane: true,
      grille: { select: SELECTION_GRILLE_SOURCE },
    },
  },
} as const;

// Grille de l'épreuve : la copie figée, ou la grille vivante tant qu'aucune note n'a été posée. Une copie illisible :
// null (jamais une grille inventée à la place) ; l'appelant répond introuvable.
function grilleDeLEpreuve(epreuve: { instantane: unknown; grille: Parameters<typeof instantaneDepuisGrille>[0] }): InstantaneGrille | null {
  return epreuve.instantane == null ? instantaneDepuisGrille(epreuve.grille) : lireInstantane(epreuve.instantane);
}

// Le passage de ce candidat (son inscription à lui), ou null. Avant le gel, rien du jury n'est lu.
export async function passageDuCandidat(userId: string, passageId: string): Promise<PassageCandidat | null> {
  const p = await prisma.passageEpreuve.findFirst({ where: { id: passageId, inscription: { userId } }, select: SELECTION_PASSAGE });
  if (!p) return null;
  const grille = grilleDeLEpreuve(p.epreuve);
  if (!grille) return null;

  let resultat: ResultatCandidat | null = null;
  const gele = p.figeLe && p.scoreTotal !== null && p.scoreMax !== null && p.competencesValidees !== null && p.competencesTotal !== null && p.decision;
  if (gele) {
    const scelle = await prisma.passageEpreuve.findUnique({
      where: { id: p.id },
      select: {
        synthese: true,
        notes: { select: { critereId: true, valeur: true, observation: true } },
        jures: { orderBy: { createdAt: "asc" }, select: { nomSigne: true, signeLe: true, user: { select: { name: true } } } },
      },
    });
    const notes: ResultatCandidat["notes"] = {};
    for (const n of scelle?.notes ?? []) {
      const valeur = estValeurNote(n.valeur) ? n.valeur : null;
      notes[n.critereId] = { valeur, observation: n.observation?.trim() ? n.observation.trim() : null };
    }
    resultat = {
      figeLe: p.figeLe!,
      scoreTotal: p.scoreTotal!,
      scoreMax: p.scoreMax!,
      competencesValidees: p.competencesValidees!,
      competencesTotal: p.competencesTotal!,
      decision: p.decision!,
      calcul: calculerGrille(grille.competences, Object.fromEntries(Object.entries(notes).map(([id, n]) => [id, n.valeur])), baremeInstantane(grille)),
      notes,
      synthese: scelle?.synthese?.trim() ? scelle.synthese.trim() : null,
      jures: (scelle?.jures ?? []).map((j) => ({ nom: j.nomSigne ?? j.user.name, signeLe: j.signeLe })),
    };
  }

  return {
    id: p.id,
    inscriptionId: p.inscriptionId,
    statut: p.statut,
    debut: p.debut,
    fin: p.fin,
    reporteDepuis: p.reporteDepuis,
    livrableRecuLe: p.livrableRecuLe,
    figeLe: p.figeLe,
    epreuve: {
      id: p.epreuve.id,
      titre: p.epreuve.intitule?.trim() || grille.titre,
      modalite: p.epreuve.modalite,
      lieu: p.epreuve.lieu,
      lienVisio: p.epreuve.lienVisio,
      dureePresentationMin: p.epreuve.dureePresentationMin,
      dureeQuestionsMin: p.epreuve.dureeQuestionsMin,
    },
    certification: libelleCertification(grille.certification),
    bloc: [grille.bloc.code, grille.bloc.intitule].filter(Boolean).join(" · ") || null,
    grille: { titre: grille.titre, description: grille.description, competences: grille.competences, bareme: baremeInstantane(grille) },
    autoEvaluation: lireAutoEvaluation(p.autoEvaluation),
    autoEvaluationLe: p.autoEvaluationLe,
    resultat,
    signature: p.candidatTrace && p.candidatSigneLe ? { trace: p.candidatTrace, signeLe: p.candidatSigneLe, empreinte: p.candidatEmpreinte } : null,
  };
}

// L'auto-évaluation s'ouvre dès que le passage existe et se ferme au début du passage, au gel de la grille, ou si le
// candidat est marqué absent (un passage déjà passé sans date ne se rouvre pas non plus).
export function autoEvaluationOuverte(p: { figeLe: Date | null; statut: StatutPassage; debut: Date | null }, maintenant: Date): boolean {
  if (p.figeLe || p.statut === "ABSENT" || p.statut === "PASSE") return false;
  return !p.debut || maintenant < p.debut;
}

// Pourquoi l'auto-évaluation est fermée (message d'une action refusée)
function raisonFermeture(p: { figeLe: Date | null; statut: StatutPassage }) {
  if (p.figeLe) return `Le jury a signé votre grille${FINE}: l’auto-évaluation est close.`;
  if (p.statut === "ABSENT") return `Vous êtes noté absent à cette épreuve${FINE}: l’auto-évaluation est close.`;
  return `Votre passage a commencé${FINE}: l’auto-évaluation est close.`;
}

// Verrou du passage pour la transaction en cours (même clé que la notation, le gel et la réouverture)
const verrou = (tx: Prisma.TransactionClient, passageId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`jury:${passageId}`}))`;

// Enregistre l'auto-évaluation du candidat (remplace la précédente). Pose l'instantané de la grille s'il manque (comme une
// première note de juré) et refuse un critère qui n'y est pas : la grille a changé depuis l'ouverture de la page.
export async function enregistrerAutoEvaluation(a: {
  passageId: string;
  userId: string;
  notes: Readonly<Record<string, ValeurNote>>;
  maintenant?: Date;
}): Promise<Resultat<{ enregistreLe: string }>> {
  const maintenant = a.maintenant ?? new Date();
  if (!Object.keys(a.notes).length) return { ok: false, erreur: "Notez au moins un critère avant d’enregistrer." };
  return prisma.$transaction(async (tx): Promise<Resultat<{ enregistreLe: string }>> => {
    await verrou(tx, a.passageId);
    const p = await tx.passageEpreuve.findFirst({
      where: { id: a.passageId, inscription: { userId: a.userId } },
      select: { id: true, epreuveId: true, statut: true, debut: true, figeLe: true },
    });
    if (!p) return { ok: false, erreur: "Ce passage est introuvable. Rechargez la page." };
    if (!autoEvaluationOuverte(p, maintenant)) return { ok: false, erreur: raisonFermeture(p) };
    const instantane = await assurerInstantane(tx, p.epreuveId, maintenant);
    const connus = new Set(instantane.competences.flatMap((c) => c.criteres.map((cr) => cr.id)));
    if (Object.entries(a.notes).some(([id, valeur]) => !connus.has(id) || !dansEchelle(valeur, instantane.echelle)))
      return { ok: false, erreur: "La grille de l’épreuve a changé entre-temps. Rechargez la page, puis notez de nouveau." };
    await tx.passageEpreuve.update({ where: { id: p.id }, data: { autoEvaluation: { ...a.notes }, autoEvaluationLe: maintenant } });
    return { ok: true, donnees: { enregistreLe: maintenant.toISOString() } };
  });
}

// Le candidat signe son résultat, une fois : la grille doit être gelée (son contenu scellé par `contenuEmpreinte`), le
// candidat présent, sa signature pas encore posée. L'empreinte de sa signature scelle aussi le contenu signé.
export async function signerResultat(a: {
  passageId: string;
  userId: string;
  trace: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<Resultat<{ signeLe: string }>> {
  if (!traceSuffisant(a.trace)) return { ok: false, erreur: "Signez dans le cadre avec votre signature habituelle." };
  return prisma.$transaction(async (tx): Promise<Resultat<{ signeLe: string }>> => {
    await verrou(tx, a.passageId);
    const p = await tx.passageEpreuve.findFirst({
      where: { id: a.passageId, inscription: { userId: a.userId } },
      select: {
        id: true,
        epreuveId: true,
        inscriptionId: true,
        statut: true,
        figeLe: true,
        contenuEmpreinte: true,
        candidatSigneLe: true,
        inscription: { select: { sessionId: true } },
      },
    });
    if (!p) return { ok: false, erreur: "Ce passage est introuvable. Rechargez la page." };
    if (p.statut === "ABSENT") return { ok: false, erreur: `Vous êtes noté absent à cette épreuve${FINE}: il n’y a pas de résultat à signer.` };
    if (!p.figeLe || !p.contenuEmpreinte) return { ok: false, erreur: "Votre résultat n’est pas encore arrêté par le jury. Rechargez la page." };
    if (p.candidatSigneLe) return { ok: false, erreur: "Vous avez déjà signé votre résultat." };

    const signeLe = new Date();
    const ip = a.ip?.slice(0, 100) ?? null;
    const userAgent = a.userAgent?.slice(0, 500) ?? null;
    const empreinte = empreinteSignatureJury({
      passageId: p.id,
      role: "candidat",
      userId: a.userId,
      trace: a.trace,
      signeLe,
      ip,
      userAgent,
      contenuEmpreinte: p.contenuEmpreinte,
    });
    const { count } = await tx.passageEpreuve.updateMany({
      where: { id: p.id, candidatSigneLe: null, figeLe: { not: null }, contenuEmpreinte: p.contenuEmpreinte },
      data: { candidatTrace: a.trace, candidatIp: ip, candidatUserAgent: userAgent, candidatEmpreinte: empreinte, candidatSigneLe: signeLe },
    });
    if (!count) return { ok: false, erreur: "Votre résultat a changé entre-temps. Rechargez la page." };
    await tx.activite.create({
      data: {
        userId: a.userId,
        type: ACTIVITE_JURY.signeCandidat,
        details: {
          passageId: p.id,
          epreuveId: p.epreuveId,
          inscriptionId: p.inscriptionId,
          sessionId: p.inscription.sessionId,
          empreinte,
          contenuEmpreinte: p.contenuEmpreinte,
        },
      },
    });
    return { ok: true, donnees: { signeLe: signeLe.toISOString() } };
  });
}
