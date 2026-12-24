import "server-only";
import type { MomentReponse, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { type QuestionQuestionnaire, questionsQuestionnaireSchema, type Reponses, reponsesSchema } from "@/lib/validations/qualiopi";

// Résultats d'un questionnaire (onglet Résultats de /admin/questionnaires/<id>) et export CSV de ses réponses, filtrés par
// session et, pour l'évaluation des acquis, par moment (entrée ou sortie). Calculés à la lecture, jamais stockés.

export type FiltresResultats = { sessionId: string | null; moment: MomentReponse | null };

// Réponses de texte montrées à l'écran (les plus récentes) ; l'export CSV les a toutes.
export const TEXTES_MONTRES = 50;

export type ResultatQuestion =
  | {
      id: string;
      type: "echelle";
      intitule: string;
      libelleMin: string | null;
      libelleMax: string | null;
      repondants: number;
      moyenne: number | null;
      repartition: number[];
    }
  | { id: string; type: "choix"; intitule: string; multiple: boolean; repondants: number; options: { libelle: string; nombre: number; bonne: boolean }[] }
  | { id: string; type: "texte"; intitule: string; repondants: number; textes: { id: string; texte: string; auteur: string; date: Date }[] };

const arrondi = (n: number) => Math.round(n * 10) / 10;
const moyenne = (valeurs: number[]) => (valeurs.length ? arrondi(valeurs.reduce((a, b) => a + b, 0) / valeurs.length) : null);

// Questions lisibles d'un questionnaire (une valeur abîmée en base rend une liste vide plutôt qu'une page en erreur).
export function lireQuestions(valeur: unknown): QuestionQuestionnaire[] {
  const r = questionsQuestionnaireSchema.safeParse(valeur);
  return r.success ? r.data : [];
}

function lireReponses(valeur: unknown): Reponses {
  const r = reponsesSchema.safeParse(valeur);
  return r.success ? r.data : {};
}

const filtreReponses = (questionnaireId: string, f: FiltresResultats): Prisma.ReponseQuestionnaireWhereInput => ({
  questionnaireId,
  ...(f.moment ? { moment: f.moment } : {}),
  ...(f.sessionId ? { inscription: { sessionId: f.sessionId } } : {}),
});

const SELECTION_REPONSE = {
  id: true,
  moment: true,
  reponses: true,
  score: true,
  note: true,
  createdAt: true,
  inscription: {
    select: {
      user: { select: { name: true, email: true } },
      session: { select: { nom: true, formation: { select: { titre: true } } } },
    },
  },
} as const;

// Sessions proposées dans le filtre : celles de la formation du questionnaire, et toutes celles qui y ont répondu
// (questionnaire commun à toutes les formations).
export async function sessionsDuQuestionnaire(questionnaireId: string, formationId: string | null) {
  return prisma.sessionFormation.findMany({
    where: {
      OR: [...(formationId ? [{ formationId }] : []), { inscriptions: { some: { reponses: { some: { questionnaireId } } } } }],
    },
    orderBy: { debut: "desc" },
    select: { id: true, nom: true, debut: true, formation: { select: { titre: true } } },
  });
}

export async function resultatsQuestionnaire(questionnaireId: string, questions: QuestionQuestionnaire[], filtres: FiltresResultats) {
  const lignes = await prisma.reponseQuestionnaire.findMany({
    where: filtreReponses(questionnaireId, filtres),
    orderBy: { createdAt: "desc" },
    select: SELECTION_REPONSE,
  });
  const lues = lignes.map((l) => ({ ...l, valeurs: lireReponses(l.reponses) }));

  const parQuestion: ResultatQuestion[] = questions.map((q) => {
    const donnees = lues.map((l) => ({ ligne: l, r: l.valeurs[q.id] })).filter((x) => x.r !== undefined && x.r !== "" && !(Array.isArray(x.r) && !x.r.length));
    if (q.type === "echelle") {
      const notes = donnees.map((x) => x.r).filter((r): r is number => typeof r === "number" && r >= 1 && r <= 5);
      const repartition = [1, 2, 3, 4, 5].map((n) => notes.filter((r) => r === n).length);
      return {
        id: q.id,
        type: "echelle",
        intitule: q.intitule,
        libelleMin: q.libelleMin ?? null,
        libelleMax: q.libelleMax ?? null,
        repondants: notes.length,
        moyenne: moyenne(notes),
        repartition,
      };
    }
    if (q.type === "choix") {
      const choisis = donnees.map((x) => (Array.isArray(x.r) ? x.r : typeof x.r === "number" ? [x.r] : [])).filter((c) => c.length);
      return {
        id: q.id,
        type: "choix",
        intitule: q.intitule,
        multiple: q.multiple,
        repondants: choisis.length,
        options: q.options.map((libelle, i) => ({ libelle, nombre: choisis.filter((c) => c.includes(i)).length, bonne: q.bonnes.includes(i) })),
      };
    }
    const textes = donnees
      .filter((x): x is typeof x & { r: string } => typeof x.r === "string" && x.r.trim() !== "")
      .map((x) => ({ id: x.ligne.id, texte: x.r.trim(), auteur: x.ligne.inscription.user.name, date: x.ligne.createdAt }));
    return { id: q.id, type: "texte", intitule: q.intitule, repondants: textes.length, textes: textes.slice(0, TEXTES_MONTRES) };
  });

  const scores = (m?: MomentReponse) => moyenne(lues.filter((l) => !m || l.moment === m).flatMap((l) => (l.score === null ? [] : [l.score])));
  return {
    total: lues.length,
    parMoment: { ENTREE: lues.filter((l) => l.moment === "ENTREE").length, SORTIE: lues.filter((l) => l.moment === "SORTIE").length },
    scoreMoyen: scores(),
    scoreEntree: scores("ENTREE"),
    scoreSortie: scores("SORTIE"),
    noteMoyenne: moyenne(lues.flatMap((l) => (l.note === null ? [] : [l.note]))),
    parQuestion,
  };
}

// ---------- Export CSV ----------

// Même format que le relevé d'assiduité (lib/fiche-eleve.ts) : UTF-8 avec BOM, « ; », CRLF ; une cellule qui commencerait
// par = + - @ est préfixée d'une apostrophe (un tableur ne l'exécute pas).
function cellule(valeur: string | number | null | undefined) {
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "number") return String(valeur).replace(".", ",");
  let texte = valeur.replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t]/.test(texte)) texte = `'${texte}`;
  return /[;"\n]/.test(texte) || texte !== texte.trim() ? `"${texte.replace(/"/g, '""')}"` : texte;
}

const jourFr = (d: Date) => {
  const { jour, heure } = partiesParis(d);
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)} ${heure}`;
};

const MOMENT_CSV: Record<MomentReponse, string> = { UNIQUE: "", ENTREE: "Entrée", SORTIE: "Sortie" };

function valeurCsv(q: QuestionQuestionnaire, r: Reponses[string] | undefined) {
  if (r === undefined) return "";
  if (q.type === "choix") {
    const choix = Array.isArray(r) ? r : typeof r === "number" ? [r] : [];
    return choix.map((i) => q.options[i] ?? `Réponse ${i + 1}`).join(" | ");
  }
  return typeof r === "number" ? r : Array.isArray(r) ? r.join(" | ") : r;
}

function nomFichier(titre: string) {
  const base = titre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 60);
  return `reponses-${base || "questionnaire"}-${partiesParis(new Date()).jour}.csv`;
}

export async function exportReponses(questionnaireId: string, filtres: FiltresResultats) {
  const questionnaire = await prisma.questionnaire.findUnique({ where: { id: questionnaireId }, select: { titre: true, type: true, questions: true } });
  if (!questionnaire) return null;
  const questions = lireQuestions(questionnaire.questions);
  const lignes = await prisma.reponseQuestionnaire.findMany({
    where: filtreReponses(questionnaireId, filtres),
    orderBy: { createdAt: "asc" },
    select: SELECTION_REPONSE,
  });
  const evaluation = questionnaire.type === "EVALUATION";
  const satisfaction = questionnaire.type === "SATISFACTION_CHAUD" || questionnaire.type === "SATISFACTION_FROID";
  const entete = [
    "Date",
    "Stagiaire",
    "Adresse e-mail",
    "Formation",
    "Session",
    ...(evaluation ? ["Moment", "Score (%)"] : []),
    ...(satisfaction ? ["Note moyenne (sur 5)"] : []),
    ...questions.map((q) => q.intitule),
  ];
  const corps = lignes.map((l) => {
    const valeurs = lireReponses(l.reponses);
    return [
      jourFr(l.createdAt),
      l.inscription.user.name,
      l.inscription.user.email,
      l.inscription.session.formation.titre,
      l.inscription.session.nom,
      ...(evaluation ? [MOMENT_CSV[l.moment], l.score] : []),
      ...(satisfaction ? [l.note] : []),
      ...questions.map((q) => valeurCsv(q, valeurs[q.id])),
    ];
  });
  const csv = `﻿${[entete, ...corps].map((l) => l.map(cellule).join(";")).join("\r\n")}\r\n`;
  return { csv, fichier: nomFichier(questionnaire.titre) };
}
