import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { DOMAINE_APERCU, SANS_APERCU, sqlSansApercu } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { fermeJusquau } from "@/lib/ouverture";

// Statistiques de l'admin. Les jours sont ceux de Paris ; une « semaine » est une fenêtre de 7 jours qui finit aujourd'hui.
// Les comptes d'aperçu des admins (lib/apercu.ts) n'y comptent jamais : ni visites, ni leçons, ni accès, ni questions.

// Ligne dont l'auteur (`userId`) n'est pas un compte d'aperçu ; un auteur supprimé (userId vide) compte comme avant.
const horsApercu = (colonneUserId: string) =>
  Prisma.sql`NOT EXISTS (SELECT 1 FROM "user" ua WHERE ua."id" = ${Prisma.raw(colonneUserId)} AND ua."email" LIKE ${`%${DOMAINE_APERCU}`})`;

const SEMAINES = 12;
const JOUR_MS = 86_400_000;

// Jour de Paris d'une colonne horodatée (stockée en UTC sans fuseau)
const jourParis = (colonne: string) => Prisma.raw(`(("${colonne}" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Paris')::date`);

function aujourdhui() {
  return new Date(`${partiesParis(new Date()).jour}T00:00:00Z`);
}

type Ligne = { semaine: number; n: bigint };

// Compte par fenêtre de 7 jours, de la plus ancienne (indice 0) à la courante (indice 11).
function parSemaine(lignes: Ligne[]) {
  const serie = Array.from({ length: SEMAINES }, () => 0);
  for (const l of lignes) if (l.semaine >= 0 && l.semaine < SEMAINES) serie[SEMAINES - 1 - l.semaine] = Number(l.n);
  return serie;
}

// Premier jour de mesure (jour de Paris) : la présence quotidienne (`VisiteJour`) et les questions sous les leçons
// existent depuis le lancement du LMS. Une fenêtre de 7 jours finie avant n'est pas « zéro », elle n'est pas mesurée.
export const DEBUT_MESURE = "2026-10-28";
// `precedente` est null quand la fenêtre de 7 jours d'avant n'était pas mesurée (pas de comparaison à un zéro qui n'en est pas un). Une fenêtre
// compte comme mesurée si elle finit après DEBUT_MESURE ; avant, à partir de la première fenêtre qui a des données
// (données de démonstration en développement).
export type Indicateur = { cle: string; libelle: string; valeur: number; precedente: number | null; contexte: string };

export async function indicateurs(): Promise<Indicateur[]> {
  const jour = aujourdhui();
  const depuis = new Date(jour.getTime() - (SEMAINES * 7 - 1) * JOUR_MS);
  // Les horodatages sont en UTC : on prend un jour de marge, le regroupement par jour de Paris fait le reste.
  const marge = new Date(depuis.getTime() - JOUR_MS);

  const [actifs, terminees, acces, questions] = await Promise.all([
    prisma.$queryRaw<Ligne[]>`
      SELECT (${jour}::date - "jour") / 7 AS semaine, COUNT(DISTINCT "userId") AS n
      FROM "VisiteJour" v WHERE "jour" >= ${depuis}::date AND ${horsApercu(`v."userId"`)} GROUP BY 1`,
    // Leçons terminées par des élèves (pas l'administration), une fois par élève et par leçon
    prisma.$queryRaw<Ligne[]>`
      SELECT (${jour}::date - ${jourParis("termineeLe")}) / 7 AS semaine, COUNT(*) AS n
      FROM "Progression" p JOIN "user" u ON u."id" = p."userId"
      WHERE p."statut" = 'TERMINEE' AND u."role" = 'ELEVE' AND ${sqlSansApercu(`u."email"`)} AND p."termineeLe" >= ${marge} GROUP BY 1`,
    // Accès ouverts par un achat ou à la main : l'import de Circle n'est pas une vente de la semaine, et un accès donné par
    // une automatisation (tag posé) suit un geste déjà compté.
    prisma.$queryRaw<Ligne[]>`
      SELECT (${jour}::date - ${jourParis("createdAt")}) / 7 AS semaine, COUNT(*) AS n
      FROM "Acces" a WHERE "createdAt" >= ${marge} AND "origine" NOT IN ('IMPORT_CIRCLE', 'AUTOMATISATION') AND ${horsApercu(`a."userId"`)} GROUP BY 1`,
    prisma.$queryRaw<Ligne[]>`
      SELECT (${jour}::date - ${jourParis("createdAt")}) / 7 AS semaine, COUNT(*) AS n
      FROM "Commentaire" c WHERE "parentId" IS NULL AND "equipe" = false AND "supprimeLe" IS NULL AND "createdAt" >= ${marge} AND ${horsApercu(`c."userId"`)}
      GROUP BY 1`,
  ]);

  // Fenêtre i (0 = la plus ancienne) : elle finit SEMAINES - 1 - i semaines avant aujourd'hui.
  const debutMesure = new Date(`${DEBUT_MESURE}T00:00:00Z`).getTime();
  const finFenetre = (i: number) => jour.getTime() - (SEMAINES - 1 - i) * 7 * JOUR_MS;
  const construire = (cle: string, libelle: string, lignes: Ligne[], contexte: string): Indicateur => {
    const complete = parSemaine(lignes);
    const premiereDonnee = complete.findIndex((n) => n > 0);
    const premiereMesuree = complete.findIndex((_, i) => finFenetre(i) >= debutMesure);
    const depuis = Math.min(premiereDonnee < 0 ? SEMAINES - 1 : premiereDonnee, premiereMesuree < 0 ? SEMAINES - 1 : premiereMesuree);
    return { cle, libelle, valeur: complete[SEMAINES - 1], precedente: SEMAINES - depuis > 1 ? complete[SEMAINES - 2] : null, contexte };
  };
  return [
    construire("actifs", "Élèves actifs", actifs, "Au moins une leçon ouverte"),
    construire("terminees", "Leçons terminées", terminees, "Toutes formations"),
    construire("acces", "Accès ouverts", acces, "Achats et ajouts"),
    construire("questions", "Questions posées", questions, "Sous les leçons"),
  ];
}

// `live` : titre du live de ce jour-là (heure de Paris), pour annoter un pic de la courbe.
export type JourActivite = { jour: string; actifs: number; live?: string };

// Élèves actifs par jour (au moins une leçon ouverte), jours sans activité compris, sur les `jours` derniers jours
// complets : la courbe s'arrête à hier. Le jour en cours, à moitié écoulé, ferait croire à une chute et tirerait la
// moyenne vers le bas ; il est rendu à part (`aujourdhui`).
// Les jours d'avant la mesure (DEBUT_MESURE, et sans donnée) ne sont pas rendus : un zéro qui n'a pas été mesuré tirerait
// la moyenne vers le bas. `tronque` : la période demandée commence avant la mesure.
export async function activiteQuotidienne(jours: number): Promise<{ jours: JourActivite[]; aujourdhui: number; tronque: boolean }> {
  const auj = aujourdhui();
  const debut = new Date(auj.getTime() - jours * JOUR_MS);
  const [lignes, lives] = await Promise.all([
    prisma.$queryRaw<{ jour: Date; n: bigint }[]>`
      SELECT "jour", COUNT(*) AS n FROM "VisiteJour" v WHERE "jour" >= ${debut}::date AND ${horsApercu(`v."userId"`)} GROUP BY "jour"`,
    prisma.evenement.findMany({
      where: { debut: { gte: new Date(debut.getTime() - JOUR_MS), lt: auj } },
      orderBy: { debut: "asc" },
      select: { titre: true, debut: true },
    }),
  ]);
  const parJour = new Map(lignes.map((l) => [l.jour.toISOString().slice(0, 10), Number(l.n)]));
  const liveDuJour = new Map<string, string>();
  for (const l of lives) {
    const jour = partiesParis(l.debut).jour;
    if (!liveDuJour.has(jour)) liveDuJour.set(jour, l.titre);
  }
  const tous: JourActivite[] = Array.from({ length: jours }, (_, i) => {
    const jour = new Date(debut.getTime() + i * JOUR_MS).toISOString().slice(0, 10);
    const live = liveDuJour.get(jour);
    return { jour, actifs: parJour.get(jour) ?? 0, ...(live ? { live } : {}) };
  });
  const depuis = tous.findIndex((j) => j.jour >= DEBUT_MESURE || j.actifs > 0);
  const mesures = depuis < 0 ? [] : tous.slice(depuis);
  return { jours: mesures, aujourdhui: parJour.get(auj.toISOString().slice(0, 10)) ?? 0, tronque: mesures.length < tous.length };
}

export async function formationsSuivies() {
  return prisma.formation.findMany({ where: { statut: "PUBLIEE" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true } });
}

// `concernes` : élèves pour qui la leçon est ouverte (module ouvert, ou déjà commencé) ; `part` se calcule sur eux.
export type EtapeDecrochage = { id: string; titre: string; module: string; moduleId: string; terminees: number; concernes: number; part: number };

// Part des élèves de la formation (accès actif) qui ont terminé chaque leçon, dans l'ordre du programme.
// Un module à ouverture différée ne compte que les élèves pour qui il est déjà ouvert : sinon tous les autres
// passeraient pour des décrocheurs. Un module optionnel (bonus) n'en est pas : le passer n'est pas décrocher.
export async function decrochage(formationId: string) {
  const formation = await prisma.formation.findUnique({
    where: { id: formationId },
    select: {
      titre: true,
      tags: { select: { id: true } },
      modules: {
        where: { optionnel: false },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          titre: true,
          ouvertureJours: true,
          ouvertureLe: true,
          lecons: {
            where: { statut: "PUBLIEE", type: { not: "JALON" } },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true, titre: true, dureeSecondes: true },
          },
        },
      },
    },
  });
  if (!formation) return null;
  const tagIds = formation.tags.map((t) => t.id);
  const eleves = await prisma.user.findMany({
    where: { role: "ELEVE", ...SANS_APERCU, acces: { some: { ...accesActif(), tagId: { in: tagIds } } } },
    // Début d'accès retenu pour l'ouverture différée : le plus ancien accès non retiré à un tag de la formation
    select: { id: true, acces: { where: { retireLe: null, tagId: { in: tagIds } }, orderBy: { debut: "asc" }, take: 1, select: { debut: true } } },
  });
  const lecons = formation.modules.flatMap((m) => m.lecons.map((l) => ({ ...l, module: m.titre, moduleId: m.id })));
  const differes = formation.modules.filter((m) => m.ouvertureJours || m.ouvertureLe);
  // Modules différés déjà commencés par chaque élève : ils restent ouverts pour lui.
  // Commencés, ou ouverts pour l'élève par une automatisation (« ouvrir le module ») : ouverts pour lui
  const commences = differes.length
    ? new Set([
        ...(
          await prisma.progression.findMany({
            where: { userId: { in: eleves.map((e) => e.id) }, lecon: { moduleId: { in: differes.map((m) => m.id) } } },
            select: { userId: true, lecon: { select: { moduleId: true } } },
          })
        ).map((p) => `${p.userId}:${p.lecon.moduleId}`),
        ...(
          await prisma.ouvertureModule.findMany({
            where: { userId: { in: eleves.map((e) => e.id) }, moduleId: { in: differes.map((m) => m.id) } },
            select: { userId: true, moduleId: true },
          })
        ).map((o) => `${o.userId}:${o.moduleId}`),
      ])
    : new Set<string>();
  const concernesParModule = new Map(
    formation.modules.map((m) => [
      m.id,
      m.ouvertureJours || m.ouvertureLe
        ? eleves.filter((e) => !fermeJusquau(m, e.acces[0]?.debut ?? null, { dejaCommence: commences.has(`${e.id}:${m.id}`) })).length
        : eleves.length,
    ]),
  );
  const comptes = eleves.length
    ? await prisma.progression.groupBy({
        by: ["leconId"],
        where: { statut: "TERMINEE", leconId: { in: lecons.map((l) => l.id) }, userId: { in: eleves.map((e) => e.id) } },
        _count: { _all: true },
      })
    : [];
  const parLecon = new Map(comptes.map((c) => [c.leconId, c._count._all]));
  const etapes: (EtapeDecrochage & { dureeSecondes: number | null })[] = lecons.map((l) => {
    const terminees = parLecon.get(l.id) ?? 0;
    const concernes = concernesParModule.get(l.moduleId) ?? eleves.length;
    return {
      id: l.id,
      titre: l.titre,
      module: l.module,
      moduleId: l.moduleId,
      dureeSecondes: l.dureeSecondes,
      terminees,
      concernes,
      part: concernes ? Math.round((terminees / concernes) * 100) : 0,
    };
  });
  // L'étape qui décroche : la plus forte baisse d'une leçon à la suivante (5 points au moins)
  let pire: { index: number; baisse: number } | null = null;
  for (let i = 1; i < etapes.length; i++) {
    // Une leçon encore fermée pour tous les élèves n'est pas une chute.
    if (!etapes[i].concernes || !etapes[i - 1].concernes) continue;
    const baisse = etapes[i - 1].part - etapes[i].part;
    if (baisse >= 5 && (!pire || baisse > pire.baisse)) pire = { index: i, baisse };
  }
  // Les mêmes étapes rangées par module (la page les replie par module, maquette s16) ; `index` : rang dans `etapes`.
  const modules = formation.modules
    .map((m) => ({ id: m.id, titre: m.titre, etapes: etapes.flatMap((e, index) => (e.moduleId === m.id ? [{ ...e, index }] : [])) }))
    .filter((m) => m.etapes.length);
  return { titre: formation.titre, eleves: eleves.length, etapes, modules, pire };
}
