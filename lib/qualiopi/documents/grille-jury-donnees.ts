import "server-only";
import type { DecisionJury, ModaliteEpreuve, StatutPassage } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { type Bareme, calculerGrille, estValeurNote, type ResultatGrille, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { baremeInstantane, instantaneDepuisGrille, lireInstantane, SELECTION_GRILLE_SOURCE } from "@/lib/qualiopi/jury/instantane";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import type { InstantaneGrille } from "@/lib/validations/jury";
import type { Organisme } from "@/lib/validations/qualiopi";

// Lecture de la grille d'évaluation d'un passage pour son PDF (lib/qualiopi/documents/grille-jury.tsx) et le dossier
// d'audit : la grille de l'épreuve (sa copie figée, ou la grille vivante tant qu'aucune note n'a été posée), les notes,
// les jurés et leurs signatures, le candidat et la sienne, la session, l'organisme. Le contrôle d'accès est fait avant
// (produireGrilleJury, lib/qualiopi/documents/index.ts) : cette lecture n'en fait aucun.

export type SignatureLue = { nom: string; trace: string | null; signeLe: Date | null; empreinte: string | null };

export type ContexteGrilleJury = {
  organisme: Organisme;
  passage: {
    id: string;
    statut: StatutPassage;
    debut: Date | null;
    fin: Date | null;
    figeLe: Date | null;
    contenuEmpreinte: string | null;
    synthese: string | null;
    // Résultat scellé au gel (vide avant)
    scelle: { scoreTotal: number; scoreMax: number; competencesValidees: number; competencesTotal: number; decision: DecisionJury } | null;
  };
  epreuve: { id: string; titre: string; modalite: ModaliteEpreuve; lieu: string | null };
  session: { nom: string; formation: string };
  grille: InstantaneGrille;
  bareme: Bareme;
  notes: Record<string, { valeur: ValeurNote | null; observation: string | null }>;
  // Calcul en direct sur les notes (au gel, les mêmes valeurs que le résultat scellé)
  calcul: ResultatGrille;
  jures: SignatureLue[];
  candidat: SignatureLue;
};

export type LectureGrilleJury = { ok: true; ctx: ContexteGrilleJury } | { ok: false; raison: "introuvable" | "illisible" };

export async function contexteGrilleJury(passageId: string): Promise<LectureGrilleJury> {
  const [p, reglages] = await Promise.all([
    prisma.passageEpreuve.findUnique({
      where: { id: passageId },
      select: {
        id: true,
        statut: true,
        debut: true,
        fin: true,
        figeLe: true,
        contenuEmpreinte: true,
        synthese: true,
        scoreTotal: true,
        scoreMax: true,
        competencesValidees: true,
        competencesTotal: true,
        decision: true,
        candidatTrace: true,
        candidatSigneLe: true,
        candidatEmpreinte: true,
        inscription: { select: { user: { select: { name: true } }, session: { select: { nom: true, formation: { select: { titre: true } } } } } },
        epreuve: { select: { id: true, intitule: true, modalite: true, lieu: true, instantane: true, grille: { select: SELECTION_GRILLE_SOURCE } } },
        jures: {
          orderBy: { createdAt: "asc" },
          select: { nomSigne: true, trace: true, signeLe: true, empreinte: true, user: { select: { name: true } } },
        },
        notes: { select: { critereId: true, valeur: true, observation: true } },
      },
    }),
    lireReglagesQualiopi(),
  ]);
  if (!p) return { ok: false, raison: "introuvable" };
  const grille = p.epreuve.instantane == null ? instantaneDepuisGrille(p.epreuve.grille) : lireInstantane(p.epreuve.instantane);
  if (!grille) return { ok: false, raison: "illisible" };

  const notes: ContexteGrilleJury["notes"] = {};
  for (const n of p.notes) {
    const valeur = estValeurNote(n.valeur) ? n.valeur : null;
    notes[n.critereId] = { valeur, observation: n.observation?.trim() ? n.observation.trim() : null };
  }
  const scelle =
    p.figeLe && p.scoreTotal !== null && p.scoreMax !== null && p.competencesValidees !== null && p.competencesTotal !== null && p.decision
      ? {
          scoreTotal: p.scoreTotal,
          scoreMax: p.scoreMax,
          competencesValidees: p.competencesValidees,
          competencesTotal: p.competencesTotal,
          decision: p.decision,
        }
      : null;

  return {
    ok: true,
    ctx: {
      organisme: reglages.organisme,
      passage: {
        id: p.id,
        statut: p.statut,
        debut: p.debut,
        fin: p.fin,
        figeLe: p.figeLe,
        contenuEmpreinte: p.contenuEmpreinte,
        synthese: p.synthese?.trim() ? p.synthese.trim() : null,
        scelle,
      },
      epreuve: { id: p.epreuve.id, titre: p.epreuve.intitule?.trim() || grille.titre, modalite: p.epreuve.modalite, lieu: p.epreuve.lieu },
      session: { nom: p.inscription.session.nom, formation: p.inscription.session.formation.titre },
      grille,
      notes,
      calcul: calculerGrille(grille.competences, Object.fromEntries(Object.entries(notes).map(([id, n]) => [id, n.valeur])), baremeInstantane(grille)),
      bareme: baremeInstantane(grille),
      jures: p.jures.map((j) => ({ nom: j.nomSigne ?? j.user.name, trace: j.trace, signeLe: j.signeLe, empreinte: j.empreinte })),
      candidat: { nom: p.inscription.user.name, trace: p.candidatTrace, signeLe: p.candidatSigneLe, empreinte: p.candidatEmpreinte },
    },
  };
}
