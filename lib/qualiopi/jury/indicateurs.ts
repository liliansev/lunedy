import "server-only";
import { prisma } from "@/lib/db";
import { lireFiche } from "@/lib/validations/qualiopi";

// Indicateur 3 du Référentiel national qualité (taux d'obtention des certifications et des blocs) tel que la plateforme
// le mesure : les passages des épreuves de certification jugés par un jury (grille gelée à la première signature d'un
// juré, `PassageEpreuve.decision`). Le taux publié est celui des blocs validés : toutes les compétences du bloc validées.
// Les absents ne comptent pas dans le taux (aucune décision) : ils sont comptés à part. Le taux d'obtention de la
// certification entière reste du ressort du certificateur (dit dans lib/qualiopi/couverture.ts).

// Même seuil que les autres indicateurs de résultats (ECHANTILLON_MIN de lib/qualiopi/indicateurs.ts, qui importe ce
// module) : sous 3 passages jugés, l'écran dit « pas encore assez de données ».
const ECHANTILLON_MIN = 3;

export type ResultatsJury = {
  // Part des passages jugés dont le bloc est validé, en pourcentage au dixième ; null sans passage jugé
  valeur: number | null;
  // Passages jugés (une décision posée)
  echantillon: number;
  suffisant: boolean;
  valides: number;
  absents: number;
  // Score moyen des passages jugés, en pourcentage du maximum de la grille
  scoreMoyenPct: number | null;
  // Gel du dernier passage jugé
  dernierLe: Date | null;
};

const dixieme = (n: number) => Math.round(n * 10) / 10;

// Sur les passages des inscriptions données (celles de la période des indicateurs, lib/qualiopi/indicateurs.ts)
export async function resultatsJury(inscriptionIds: string[]): Promise<ResultatsJury> {
  const passages = inscriptionIds.length
    ? await prisma.passageEpreuve.findMany({
        where: { inscriptionId: { in: inscriptionIds }, OR: [{ decision: { not: null } }, { statut: "ABSENT" }] },
        select: { decision: true, statut: true, scoreTotal: true, scoreMax: true, figeLe: true },
      })
    : [];
  const juges = passages.filter((p) => p.decision !== null);
  const valides = juges.filter((p) => p.decision === "VALIDE").length;
  const scores = juges.flatMap((p) => (p.scoreTotal !== null && p.scoreMax ? [(p.scoreTotal / p.scoreMax) * 100] : []));
  const dates = juges.flatMap((p) => (p.figeLe ? [p.figeLe.getTime()] : []));
  return {
    valeur: juges.length ? dixieme((valides / juges.length) * 100) : null,
    echantillon: juges.length,
    suffisant: juges.length >= ECHANTILLON_MIN,
    valides,
    absents: passages.filter((p) => p.decision === null && p.statut === "ABSENT").length,
    scoreMoyenPct: scores.length ? dixieme(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    dernierLe: dates.length ? new Date(Math.max(...dates)) : null,
  };
}

export type EtatJury = {
  // Épreuves créées (toutes sessions)
  epreuves: number;
  // Passages jugés sur la période des indicateurs publiés (base du taux)
  figes: number;
  // Formations qui ont une épreuve et dont la fiche ne dit pas la certification, ou les débouchés (indicateur 3)
  formationsSansCertification: string[];
  formationsSansDebouches: string[];
};

// Pour le tableau Qualiopi (lib/qualiopi/couverture.ts) : `periode`, celle des indicateurs de résultats publiés
// (periodeParDefaut de lib/qualiopi/indicateurs.ts), pour que « moins de 3 résultats » dise la même chose que la page
// publique.
export async function etatJury(periode: { debut: Date; fin: Date }): Promise<EtatJury> {
  const [epreuves, figes, formations] = await Promise.all([
    prisma.epreuveCertification.count(),
    prisma.passageEpreuve.count({
      where: { decision: { not: null }, inscription: { session: { debut: { lte: periode.fin }, fin: { gte: periode.debut } } } },
    }),
    prisma.formation.findMany({
      where: { sessions: { some: { epreuves: { some: {} } } } },
      orderBy: { titre: "asc" },
      select: { titre: true, fiche: true },
    }),
  ]);
  const fiches = formations.map((f) => ({ titre: f.titre, fiche: lireFiche(f.fiche) }));
  return {
    epreuves,
    figes,
    formationsSansCertification: fiches.filter((f) => !f.fiche.certification).map((f) => f.titre),
    formationsSansDebouches: fiches.filter((f) => !f.fiche.debouches).map((f) => f.titre),
  };
}
