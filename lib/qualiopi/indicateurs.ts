import "server-only";
import { prisma } from "@/lib/db";
import { heuresRealisees } from "@/lib/qualiopi/heures";
import { resultatsJury, type ResultatsJury } from "@/lib/qualiopi/jury/indicateurs";
import { lireFiche } from "@/lib/validations/qualiopi";

// Indicateurs de résultats (indicateur 2 du Référentiel national qualité) : par formation et pour tout l'organisme, sur
// une période (12 derniers mois par défaut). Un stagiaire compte dans la période quand sa session la recoupe (début
// avant la fin de la période, fin après son début). Chaque mesure porte la taille de son échantillon ; sous
// ECHANTILLON_MIN, elle n'est pas « suffisante » et l'écran dit « pas encore assez de données » au lieu d'un taux.
// - satisfaction : notes à chaud (ReponseQuestionnaire.note, moyenne des échelles de 1 à 5), une par stagiaire (la
//   plus récente), moyenne et part des notes d'au moins 4 ;
// - complétion et abandon : parmi les sorties (TERMINEE ou ABANDON), part de chaque issue ;
// - réalisation : heures réalisées (lib/qualiopi/heures.ts) sur heures prévues (durée de la session, sinon de la
//   fiche), pour les stagiaires sortis ou dont la session est finie ; un stagiaire ne compte pas plus que ses heures
//   prévues ;
// - acquis : score de sortie moins score d'entrée de l'évaluation des acquis, en points, pour qui a les deux ;
// - réclamations : reçues dans la période (rattachées à une session de la formation pour une formation), délai moyen
//   de traitement de celles qui sont traitées ;
// - certification (indicateur 3) : passages des épreuves de certification jugés par un jury, part des blocs validés
//   (lib/qualiopi/jury/indicateurs.ts) ; un organisme sans épreuve n'a aucun passage, et l'écran ne montre rien.

export const ECHANTILLON_MIN = 3;
const MOIS_PAR_DEFAUT = 12;

export type Periode = { debut: Date; fin: Date };

export function periodeParDefaut(maintenant = new Date()): Periode {
  const debut = new Date(maintenant);
  debut.setMonth(debut.getMonth() - MOIS_PAR_DEFAUT);
  return { debut, fin: maintenant };
}

// Un taux en pourcentage (0 à 100, au dixième), null sans échantillon
export type Taux = { valeur: number | null; echantillon: number; suffisant: boolean };

export type IndicateursResultats = {
  calculeLe: Date;
  periode: Periode;
  // Stagiaires distincts et inscriptions de la période
  stagiaires: number;
  inscriptions: number;
  satisfaction: { moyenne: number | null; partSatisfaits: number | null; echantillon: number; suffisant: boolean };
  completion: Taux;
  abandon: Taux;
  realisation: Taux & { heuresRealisees: number; heuresPrevues: number };
  // Progression moyenne en points (score de sortie moins score d'entrée), et les moyennes d'entrée et de sortie
  acquis: { progression: number | null; entree: number | null; sortie: number | null; echantillon: number; suffisant: boolean };
  reclamations: { nombre: number; traitees: number; ouvertes: number; delaiMoyenJours: number | null };
  certification: ResultatsJury;
};

const dixieme = (n: number) => Math.round(n * 10) / 10;
const moyenne = (valeurs: number[]) => (valeurs.length ? dixieme(valeurs.reduce((a, b) => a + b, 0) / valeurs.length) : null);
const taux = (part: number, echantillon: number): Taux => ({
  valeur: echantillon ? dixieme((part / echantillon) * 100) : null,
  echantillon,
  suffisant: echantillon >= ECHANTILLON_MIN,
});

// Heures réalisées lues par lots (une requête par stagiaire dans lib/qualiopi/heures.ts)
async function heuresParLots(ids: string[], taille = 8) {
  const resultat = new Map<string, number>();
  for (let i = 0; i < ids.length; i += taille) {
    const lot = ids.slice(i, i + taille);
    const detail = await Promise.all(lot.map((id) => heuresRealisees(id)));
    lot.forEach((id, j) => resultat.set(id, detail[j]?.heures ?? 0));
  }
  return resultat;
}

// `formationIds` vide : tout l'organisme
async function calculer(formationIds: string[] | null, periode: Periode): Promise<IndicateursResultats> {
  const maintenant = new Date();
  const filtreFormation = formationIds ? { formationId: { in: formationIds } } : {};
  const inscriptions = await prisma.inscription.findMany({
    where: { session: { ...filtreFormation, debut: { lte: periode.fin }, fin: { gte: periode.debut } } },
    select: {
      id: true,
      userId: true,
      statut: true,
      sortieLe: true,
      session: { select: { fin: true, dureeHeures: true, formation: { select: { fiche: true } } } },
    },
  });
  const ids = inscriptions.map((i) => i.id);

  const [reponses, reclamations, certification] = await Promise.all([
    ids.length
      ? prisma.reponseQuestionnaire.findMany({
          where: { inscriptionId: { in: ids }, questionnaire: { type: { in: ["SATISFACTION_CHAUD", "EVALUATION"] } } },
          select: {
            inscriptionId: true,
            questionnaireId: true,
            moment: true,
            note: true,
            score: true,
            createdAt: true,
            questionnaire: { select: { type: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    prisma.reclamation.findMany({
      where: { createdAt: { gte: periode.debut, lte: periode.fin }, ...(formationIds ? { session: { formationId: { in: formationIds } } } : {}) },
      select: { statut: true, createdAt: true, traiteeLe: true },
    }),
    resultatsJury(ids),
  ]);

  // Satisfaction à chaud : la réponse la plus récente de chaque stagiaire (triées par date décroissante)
  const notes = new Map<string, number>();
  for (const r of reponses) {
    if (r.questionnaire.type === "SATISFACTION_CHAUD" && r.note !== null && !notes.has(r.inscriptionId)) notes.set(r.inscriptionId, r.note);
  }
  const valeursNotes = [...notes.values()];

  // Acquis : entrée et sortie d'un même questionnaire d'évaluation
  const paires = new Map<string, { entree?: number; sortie?: number }>();
  for (const r of reponses) {
    if (r.questionnaire.type !== "EVALUATION" || r.score === null) continue;
    const cle = `${r.inscriptionId}:${r.questionnaireId}`;
    const p = paires.get(cle) ?? {};
    if (r.moment === "ENTREE" && p.entree === undefined) p.entree = r.score;
    if (r.moment === "SORTIE" && p.sortie === undefined) p.sortie = r.score;
    paires.set(cle, p);
  }
  // Une paire par stagiaire (le premier questionnaire complet)
  const parStagiaire = new Map<string, { entree: number; sortie: number }>();
  for (const [cle, p] of paires) {
    const inscriptionId = cle.split(":")[0];
    if (p.entree !== undefined && p.sortie !== undefined && !parStagiaire.has(inscriptionId))
      parStagiaire.set(inscriptionId, { entree: p.entree, sortie: p.sortie });
  }
  const completes = [...parStagiaire.values()];

  // Sorties et réalisation
  const sorties = inscriptions.filter((i) => i.statut === "TERMINEE" || i.statut === "ABANDON");
  const terminees = sorties.filter((i) => i.statut === "TERMINEE").length;
  const prevues = inscriptions
    .filter((i) => i.statut === "TERMINEE" || i.statut === "ABANDON" || i.session.fin <= maintenant)
    .map((i) => ({ id: i.id, prevu: i.session.dureeHeures ?? lireFiche(i.session.formation.fiche).dureeHeures ?? null }))
    .filter((i): i is { id: string; prevu: number } => i.prevu !== null && i.prevu > 0);
  const realisees = await heuresParLots(prevues.map((p) => p.id));
  const heuresPrevues = prevues.reduce((t, p) => t + p.prevu, 0);
  const heuresFaites = prevues.reduce((t, p) => t + Math.min(realisees.get(p.id) ?? 0, p.prevu), 0);

  const traitees = reclamations.filter((r) => r.statut === "TRAITEE" && r.traiteeLe);
  const delais = traitees.map((r) => (r.traiteeLe!.getTime() - r.createdAt.getTime()) / 86_400_000);

  return {
    calculeLe: maintenant,
    periode,
    stagiaires: new Set(inscriptions.map((i) => i.userId)).size,
    inscriptions: inscriptions.length,
    satisfaction: {
      moyenne: moyenne(valeursNotes),
      partSatisfaits: valeursNotes.length ? dixieme((valeursNotes.filter((n) => n >= 4).length / valeursNotes.length) * 100) : null,
      echantillon: valeursNotes.length,
      suffisant: valeursNotes.length >= ECHANTILLON_MIN,
    },
    completion: taux(terminees, sorties.length),
    abandon: taux(sorties.length - terminees, sorties.length),
    realisation: {
      valeur: heuresPrevues ? dixieme((heuresFaites / heuresPrevues) * 100) : null,
      echantillon: prevues.length,
      suffisant: prevues.length >= ECHANTILLON_MIN,
      heuresRealisees: dixieme(heuresFaites),
      heuresPrevues: dixieme(heuresPrevues),
    },
    acquis: {
      progression: moyenne(completes.map((c) => c.sortie - c.entree)),
      entree: moyenne(completes.map((c) => c.entree)),
      sortie: moyenne(completes.map((c) => c.sortie)),
      echantillon: completes.length,
      suffisant: completes.length >= ECHANTILLON_MIN,
    },
    reclamations: {
      nombre: reclamations.length,
      traitees: traitees.length,
      ouvertes: reclamations.filter((r) => r.statut !== "TRAITEE").length,
      delaiMoyenJours: moyenne(delais),
    },
    certification,
  };
}

export function indicateursOrganisme(periode: Periode = periodeParDefaut()) {
  return calculer(null, periode);
}

export function indicateursFormation(formationId: string, periode: Periode = periodeParDefaut()) {
  return calculer([formationId], periode);
}
