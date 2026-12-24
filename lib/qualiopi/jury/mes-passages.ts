import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { BAREME_DEFAUT, calculerGrille, estValeurNote, type ObjetEvalue, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import {
  baremeInstantane,
  instantaneDepuisGrille,
  libelleCertification,
  lireAutoEvaluation,
  lireInstantane,
  SELECTION_GRILLE_SOURCE,
} from "@/lib/qualiopi/jury/instantane";
import type { InstantaneGrille, MODALITES_EPREUVE, STATUTS_PASSAGE } from "@/lib/validations/jury";

// Lectures de l'espace jury (/jury) : les passages d'un juré et la grille d'un passage à noter. Toujours filtrées sur
// la désignation (PassageJure) : un passage d'un autre juré n'est jamais lu. Du candidat, seul le nom est sélectionné :
// jamais son adresse, son financement ni ses besoins d'adaptation.

type StatutPassage = (typeof STATUTS_PASSAGE)[number];
type ModaliteEpreuve = (typeof MODALITES_EPREUVE)[number];

// État de la grille vu par ce juré :
// - absent : candidat marqué absent ;
// - a_noter : aucune note ; en_cours : notée en partie ; a_signer : complète, pas encore signée ;
// - signee_autre : figée par la signature d'un autre juré, la sienne manque ; signee : figée et signée par lui.
export type EtatGrilleJure = "absent" | "a_noter" | "en_cours" | "a_signer" | "signee_autre" | "signee";

export type PassageJureListe = {
  id: string;
  candidat: string;
  session: string;
  epreuve: string;
  modalite: ModaliteEpreuve;
  lieu: string | null;
  debut: Date | null;
  fin: Date | null;
  statut: StatutPassage;
  etat: EtatGrilleJure;
  criteresNotes: number;
  criteresTotal: number;
  // Résultat figé (première signature), sinon null
  resultat: { scoreTotal: number; scoreMax: number; decision: "VALIDE" | "NON_VALIDE"; aRetravailler: number; objet: ObjetEvalue } | null;
  // Les autres jurés du passage
  coJures: string[];
};

export type MesPassages = { aujourdhui: PassageJureListe[]; aVenir: PassageJureListe[]; aNoter: PassageJureListe[]; termines: PassageJureListe[] };

// Ce qui est à finir pour ce juré : noter, ou signer
export const resteAFaire = (etat: EtatGrilleJure) => etat !== "absent" && etat !== "signee";

// Intitulé de l'épreuve : le sien, sinon le titre de la grille
const intituleEpreuve = (e: { intitule: string | null; instantane: InstantaneGrille | null; grilleTitre: string }) =>
  e.intitule?.trim() || e.instantane?.titre || e.grilleTitre;

function etatDe(p: { statut: StatutPassage; figeLe: Date | null; monSigneLe: Date | null; criteresNotes: number; criteresTotal: number }): EtatGrilleJure {
  if (p.statut === "ABSENT") return "absent";
  if (p.figeLe) return p.monSigneLe ? "signee" : "signee_autre";
  if (p.criteresTotal > 0 && p.criteresNotes === p.criteresTotal) return "a_signer";
  return p.criteresNotes > 0 ? "en_cours" : "a_noter";
}

const parDebut = (a: PassageJureListe, b: PassageJureListe) => {
  if (!a.debut || !b.debut) return a.debut ? -1 : b.debut ? 1 : a.candidat.localeCompare(b.candidat, "fr");
  return a.debut.getTime() - b.debut.getTime();
};

// Passages où ce compte est juré, rangés pour sa journée (jour de Paris) :
// - aujourdhui : ceux du jour, quel que soit leur état, dans l'ordre de passage ;
// - termines : signés par lui ou candidat absent, les plus récents d'abord ;
// - aVenir : les jours suivants, puis ceux qui n'ont pas encore de date ;
// - aNoter : les jours passés dont la grille reste à noter ou à signer.
export async function mesPassages(userId: string, maintenant: Date): Promise<MesPassages> {
  const lignes = await prisma.passageJure.findMany({
    where: { userId },
    select: {
      signeLe: true,
      passage: {
        select: {
          id: true,
          debut: true,
          fin: true,
          statut: true,
          figeLe: true,
          scoreTotal: true,
          scoreMax: true,
          competencesValidees: true,
          competencesTotal: true,
          decision: true,
          inscription: { select: { user: { select: { name: true } }, session: { select: { nom: true } } } },
          epreuve: {
            select: {
              intitule: true,
              modalite: true,
              lieu: true,
              instantane: true,
              grille: { select: { titre: true, competences: { select: { criteres: { select: { id: true } } } } } },
            },
          },
          notes: { where: { valeur: { not: null } }, select: { critereId: true } },
          jures: { where: { userId: { not: userId } }, orderBy: { createdAt: "asc" }, select: { user: { select: { name: true } } } },
        },
      },
    },
  });

  const passages = lignes.map(({ signeLe, passage: p }): PassageJureListe => {
    const instantane = lireInstantane(p.epreuve.instantane);
    const criteres = new Set(
      instantane
        ? instantane.competences.flatMap((c) => c.criteres.map((cr) => cr.id))
        : p.epreuve.grille.competences.flatMap((c) => c.criteres.map((cr) => cr.id)),
    );
    const criteresNotes = p.notes.filter((n) => criteres.has(n.critereId)).length;
    const resultat =
      p.figeLe && p.decision && p.scoreTotal !== null && p.scoreMax !== null
        ? {
            scoreTotal: p.scoreTotal,
            scoreMax: p.scoreMax,
            decision: p.decision,
            aRetravailler: Math.max(0, (p.competencesTotal ?? 0) - (p.competencesValidees ?? 0)),
            // Une grille gelée a toujours sa copie
            objet: instantane ? baremeInstantane(instantane).objet : BAREME_DEFAUT.objet,
          }
        : null;
    return {
      id: p.id,
      candidat: p.inscription.user.name,
      session: p.inscription.session.nom,
      epreuve: intituleEpreuve({ intitule: p.epreuve.intitule, instantane, grilleTitre: p.epreuve.grille.titre }),
      modalite: p.epreuve.modalite,
      lieu: p.epreuve.lieu,
      debut: p.debut,
      fin: p.fin,
      statut: p.statut,
      etat: etatDe({ statut: p.statut, figeLe: p.figeLe, monSigneLe: signeLe, criteresNotes, criteresTotal: criteres.size }),
      criteresNotes,
      criteresTotal: criteres.size,
      resultat,
      coJures: p.jures.map((j) => j.user.name),
    };
  });

  const jour = partiesParis(maintenant).jour;
  const groupes: MesPassages = { aujourdhui: [], aVenir: [], aNoter: [], termines: [] };
  for (const p of passages) {
    const jourPassage = p.debut ? partiesParis(p.debut).jour : null;
    if (jourPassage === jour) groupes.aujourdhui.push(p);
    else if (!resteAFaire(p.etat)) groupes.termines.push(p);
    else if (jourPassage === null || jourPassage > jour) groupes.aVenir.push(p);
    else groupes.aNoter.push(p);
  }
  groupes.aujourdhui.sort(parDebut);
  groupes.aVenir.sort(parDebut);
  groupes.aNoter.sort(parDebut);
  groupes.termines.sort((a, b) => -parDebut(a, b));
  return groupes;
}

// Ce compte est-il juré d'au moins un passage ? (lien « Jury » de l'espace formateur) Une fois par requête.
export const aDesPassagesDeJury = cache(async (userId: string): Promise<boolean> => {
  return (await prisma.passageJure.findFirst({ where: { userId }, select: { passageId: true } })) !== null;
});

export type NoteNotation = { valeur: ValeurNote | null; observation: string | null; version: number; parId: string | null; parNom: string | null; majLe: Date };
export type JureNotation = { userId: string; nom: string; signeLe: Date | null };

export type PassageNotation = {
  id: string;
  statut: StatutPassage;
  debut: Date | null;
  fin: Date | null;
  candidat: string;
  session: { nom: string; formation: string };
  epreuve: {
    id: string;
    intitule: string;
    modalite: ModaliteEpreuve;
    lieu: string | null;
    lienVisio: string | null;
    dureePresentationMin: number;
    dureeQuestionsMin: number;
  };
  // La grille de l'épreuve : sa copie figée (instantané) si une note l'a déjà posée, sinon la grille vivante convertie
  // en mémoire (même forme, mêmes identifiants de critères ; la première note posera la copie)
  grille: InstantaneGrille;
  certification: string;
  instantanePose: boolean;
  notes: Record<string, NoteNotation>;
  autoEvaluation: Partial<Record<string, ValeurNote>>;
  synthese: { texte: string | null; version: number };
  jures: JureNotation[];
  figeLe: Date | null;
  resultat: { scoreTotal: number; scoreMax: number; competencesValidees: number; competencesTotal: number; decision: "VALIDE" | "NON_VALIDE" } | null;
};

// Le passage tel qu'un de ses jurés le note, ou null s'il n'existe pas ou si ce compte n'en est pas juré
export async function passagePourNotation(passageId: string, userId: string, maintenant: Date = new Date()): Promise<PassageNotation | null> {
  const p = await prisma.passageEpreuve.findFirst({
    where: { id: passageId, jures: { some: { userId } } },
    select: {
      id: true,
      statut: true,
      debut: true,
      fin: true,
      figeLe: true,
      synthese: true,
      syntheseVersion: true,
      autoEvaluation: true,
      scoreTotal: true,
      scoreMax: true,
      competencesValidees: true,
      competencesTotal: true,
      decision: true,
      inscription: { select: { user: { select: { name: true } }, session: { select: { nom: true, formation: { select: { titre: true } } } } } },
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
      jures: { orderBy: { createdAt: "asc" }, select: { userId: true, signeLe: true, nomSigne: true, user: { select: { name: true } } } },
      notes: { select: { critereId: true, valeur: true, observation: true, version: true, updatedAt: true, parId: true, par: { select: { name: true } } } },
    },
  });
  if (!p) return null;

  const instantane = lireInstantane(p.epreuve.instantane);
  // Copie posée mais illisible : jamais une grille inventée à la place (lireInstantane l'a journalisé)
  if (p.epreuve.instantane !== null && !instantane) throw new Error(`[jury] instantané illisible (épreuve ${p.epreuve.id})`);
  const grille = instantane ?? instantaneDepuisGrille(p.epreuve.grille, maintenant);

  const resultat =
    p.figeLe && p.decision && p.scoreTotal !== null && p.scoreMax !== null && p.competencesValidees !== null && p.competencesTotal !== null
      ? {
          scoreTotal: p.scoreTotal,
          scoreMax: p.scoreMax,
          competencesValidees: p.competencesValidees,
          competencesTotal: p.competencesTotal,
          decision: p.decision,
        }
      : null;

  return {
    id: p.id,
    statut: p.statut,
    debut: p.debut,
    fin: p.fin,
    candidat: p.inscription.user.name,
    session: { nom: p.inscription.session.nom, formation: p.inscription.session.formation.titre },
    epreuve: {
      id: p.epreuve.id,
      intitule: intituleEpreuve({ intitule: p.epreuve.intitule, instantane: grille, grilleTitre: p.epreuve.grille.titre }),
      modalite: p.epreuve.modalite,
      lieu: p.epreuve.lieu,
      lienVisio: p.epreuve.lienVisio,
      dureePresentationMin: p.epreuve.dureePresentationMin,
      dureeQuestionsMin: p.epreuve.dureeQuestionsMin,
    },
    grille,
    certification: libelleCertification(grille.certification),
    instantanePose: instantane !== null,
    notes: Object.fromEntries(
      p.notes.map((n) => [
        n.critereId,
        {
          valeur: estValeurNote(n.valeur) ? n.valeur : null,
          observation: n.observation,
          version: n.version,
          parId: n.parId,
          parNom: n.par?.name ?? null,
          majLe: n.updatedAt,
        },
      ]),
    ),
    autoEvaluation: lireAutoEvaluation(p.autoEvaluation),
    synthese: { texte: p.synthese, version: p.syntheseVersion },
    jures: p.jures.map((j) => ({ userId: j.userId, nom: j.nomSigne ?? j.user.name, signeLe: j.signeLe })),
    figeLe: p.figeLe,
    resultat,
  };
}

// Résultat en cours d'une grille d'après ses notes (pour l'en-tête et la liste) : même calcul que l'écran et le gel
export function resultatEnCours(p: Pick<PassageNotation, "grille" | "notes">) {
  return calculerGrille(p.grille.competences, Object.fromEntries(Object.entries(p.notes).map(([id, n]) => [id, n.valeur])), baremeInstantane(p.grille));
}
