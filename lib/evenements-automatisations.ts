import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { DeclencheurAutomatisation } from "@/generated/prisma/enums";
import { aSeuil, estDiffere } from "@/lib/validations/automatisations";

// File d'attente durable des automatisations (modèle EvenementAutomatisation), générique : un déclencheur (`type`), un
// élève, une source selon le type, des données libres, une clé d'unicité. Ce qui pourrait déclencher une automatisation
// est écrit dans la MÊME transaction que sa cause (tag posé ou retiré, accès d'un achat, fin d'un accès), pour qu'une
// coupure entre les deux ne perde rien. lib/automatisations.ts l'applique aussitôt après, et son tour (chaque minute)
// reprend ce qui est dû et pas encore traité. Un nouveau déclencheur (formation terminée, échéance d'un délai…) n'a besoin
// que d'une valeur d'enum et de sa source : la table ne change pas. Module à part, sans dépendance au moteur :
// lib/acces.ts et lib/etiquettes.ts l'importent sans boucle d'imports.

// Délai de grâce : le traitement lancé juste après l'écriture a 2 min avant que le tour ne le reprenne.
export const GRACE_AVANT_REPRISE_MS = 2 * 60_000;

export type EvenementACreer = {
  type: DeclencheurAutomatisation;
  userId: string;
  // Selon le type : tag (TAG_AJOUTE, TAG_RETIRE), offre (OFFRE_ACHETEE), groupe d'accès (ACCES_DONNE, ACCES_TERMINE),
  // formation (FORMATION_TERMINEE), module (MODULE_TERMINE) ; pour un déclencheur différé (DELAI_APRES_ACCES, INACTIF,
  // ACCES_EXPIRE_BIENTOT, QUESTION_SANS_REPONSE), l'automatisation elle-même : son délai lui est propre. Pour les
  // déclencheurs à source facultative ou multiple (livrable, paiement, live, question, quiz, progression), l'objet le
  // plus précis (leçon, live, formation, offre ou groupe), et toutes les sources possibles dans `donnees.sources`
  // (lib/declencheurs-automatisations.ts).
  sourceId: string;
  donnees?: Prisma.InputJsonObject;
  // Idempotence : un événement de même clé déjà écrit n'est pas réécrit (achat : `achat:<session Stripe>`)
  cle?: string;
  profondeur?: number;
  origine?: string | null;
  silencieux?: boolean;
  // Dû à partir de (par défaut, après le délai de grâce) : un déclencheur différé l'écrira à son échéance
  prevuLe?: Date;
};

export const cleAchat = (session: string) => `achat:${session}`;

// Sources qu'un événement peut satisfaire (déclencheurs à source facultative ou multiple) : la leçon et sa formation, le
// live et ses groupes, l'offre et les groupes d'un abonnement…
export type SourcesEvenement = { formation?: string; lecon?: string; groupes?: string[]; offre?: string; live?: string };

// Colonnes d'une automatisation qui décident si un événement la concerne
export type SourceAutomatisation = {
  id: string;
  declencheur: DeclencheurAutomatisation | null;
  etiquetteSourceId: string | null;
  offreSourceId: string | null;
  groupeSourceId: string | null;
  formationSourceId: string | null;
  moduleSourceId: string | null;
  leconSourceId: string | null;
  liveSourceId: string | null;
  seuil: number | null;
};
export const COLONNES_SOURCE = {
  id: true,
  declencheur: true,
  etiquetteSourceId: true,
  offreSourceId: true,
  groupeSourceId: true,
  formationSourceId: true,
  moduleSourceId: true,
  leconSourceId: true,
  liveSourceId: true,
  seuil: true,
} as const satisfies Prisma.AutomatisationSelect;

const objet = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const chaine = (v: unknown) => (typeof v === "string" && v ? v : undefined);
export function sourcesEvenement(donnees: unknown): SourcesEvenement {
  const s = objet(objet(donnees).sources);
  const groupes = Array.isArray(s.groupes) ? s.groupes.filter((g): g is string => typeof g === "string") : undefined;
  return { formation: chaine(s.formation), lecon: chaine(s.lecon), groupes, offre: chaine(s.offre), live: chaine(s.live) };
}
// Seuil porté par l'événement : pourcentage atteint (PROGRESSION_ATTEINTE) ou nombre d'essais échoués (QUIZ_ECHOUE)
export function seuilEvenement(donnees: unknown): number | null {
  const d = objet(donnees);
  const v = d.seuil ?? d.essais;
  return typeof v === "number" ? v : null;
}

// L'automatisation est-elle concernée par l'événement ? Même déclencheur, et :
// - déclencheur différé : l'événement la désigne elle-même ;
// - source unique (tag, offre, groupe, formation, module) : la même source ;
// - source facultative ou multiple : pas de source (toutes), ou l'une des sources de l'événement ;
// - seuil : progression, le seuil atteint ; quiz, le nombre d'essais échoués.
// Seule règle de correspondance : utilisée pour n'écrire que les événements utiles et pour créer les exécutions.
export function automatisationConcernee(a: SourceAutomatisation, ev: { type: DeclencheurAutomatisation; sourceId: string | null; donnees?: unknown }) {
  if (a.declencheur !== ev.type) return false;
  if (estDiffere(ev.type)) return a.id === ev.sourceId;
  switch (ev.type) {
    case "TAG_AJOUTE":
    case "TAG_RETIRE":
      return a.etiquetteSourceId === ev.sourceId;
    case "OFFRE_ACHETEE":
      return a.offreSourceId === ev.sourceId;
    case "ACCES_DONNE":
    case "ACCES_TERMINE":
      return a.groupeSourceId === ev.sourceId;
    case "FORMATION_TERMINEE":
      return a.formationSourceId === ev.sourceId;
    case "MODULE_TERMINE":
      return a.moduleSourceId === ev.sourceId;
    default:
      break;
  }
  if (aSeuil(ev.type) && a.seuil !== seuilEvenement(ev.donnees)) return false;
  const s = sourcesEvenement(ev.donnees);
  if (ev.type === "PROGRESSION_ATTEINTE") return a.formationSourceId !== null && a.formationSourceId === (s.formation ?? ev.sourceId);
  const sansSource = !a.etiquetteSourceId && !a.offreSourceId && !a.groupeSourceId && !a.formationSourceId && !a.moduleSourceId && !a.leconSourceId && !a.liveSourceId;
  return (
    sansSource ||
    (a.formationSourceId !== null && a.formationSourceId === s.formation) ||
    (a.leconSourceId !== null && a.leconSourceId === s.lecon) ||
    (a.groupeSourceId !== null && Boolean(s.groupes?.includes(a.groupeSourceId))) ||
    (a.offreSourceId !== null && a.offreSourceId === s.offre) ||
    (a.liveSourceId !== null && a.liveSourceId === s.live)
  );
}

// Écrit, dans la transaction `tx`, un événement pour chaque déclenchement auquel une automatisation ACTIVE s'applique
// (rien n'est écrit sinon : la table ne garde que ce qui a du travail). Rend leurs identifiants, à traiter après la
// transaction (traiterEvenement). Un événement de même clé n'est pas réécrit.
export async function enregistrerEvenements(tx: Prisma.TransactionClient, evenements: EvenementACreer[]): Promise<string[]> {
  if (!evenements.length) return [];
  const actives = await tx.automatisation.findMany({
    where: { active: true, declencheur: { in: [...new Set(evenements.map((e) => e.type))] } },
    select: COLONNES_SOURCE,
  });
  const retenus = evenements.filter((e) => actives.some((a) => automatisationConcernee(a, e)));
  if (!retenus.length) return [];
  const du = new Date(Date.now() + GRACE_AVANT_REPRISE_MS);
  const crees = await tx.evenementAutomatisation.createManyAndReturn({
    data: retenus.map((e) => ({
      type: e.type,
      userId: e.userId,
      sourceId: e.sourceId,
      donnees: e.donnees,
      cle: e.cle ?? null,
      profondeur: e.profondeur ?? 0,
      origine: e.origine ?? null,
      silencieux: e.silencieux ?? false,
      prochainEssaiLe: e.prevuLe ?? du,
    })),
    skipDuplicates: true,
    select: { id: true },
  });
  return crees.map((c) => c.id);
}

export type SuiteEvenements = { profondeur: number; origine: string | null; silencieux: boolean };
export type OuvertureAcces = { accesId: string; userId: string; tagId: string };

// « Groupe d'accès donné » (ACCES_DONNE) : dans la transaction qui rend des accès actifs (création, réouverture,
// rétablissement, abonnement réglé), un événement pour chaque groupe que l'élève n'avait pas déjà par un autre accès
// actif. Compté après l'écriture, sous un verrou par élève et par groupe : deux ouvertures simultanées du même groupe
// n'en font qu'un (la seconde voit la première). Clé d'unicité par accès et par ouverture. Rien n'est écrit sans
// automatisation active de ce groupe. L'import Circle n'appelle pas cette fonction.
export async function evenementsAccesDonne(tx: Prisma.TransactionClient, ouvertures: OuvertureAcces[], suite: Partial<SuiteEvenements> = {}): Promise<string[]> {
  if (!ouvertures.length) return [];
  const attendus = await tx.automatisation.findMany({
    where: { active: true, declencheur: "ACCES_DONNE", groupeSourceId: { in: [...new Set(ouvertures.map((o) => o.tagId))] } },
    select: { groupeSourceId: true },
  });
  const groupes = new Set(attendus.map((a) => a.groupeSourceId));
  const maintenant = new Date();
  const nouveaux: EvenementACreer[] = [];
  for (const o of ouvertures.filter((x) => groupes.has(x.tagId))) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acces-donne:${o.userId}:${o.tagId}`}))`;
    const actifs = await tx.acces.count({
      where: { userId: o.userId, tagId: o.tagId, retireLe: null, OR: [{ fin: null }, { fin: { gt: maintenant } }] },
    });
    if (actifs !== 1) continue;
    nouveaux.push({ type: "ACCES_DONNE", userId: o.userId, sourceId: o.tagId, cle: `acces-donne:${o.accesId}:${maintenant.getTime()}`, ...suite });
  }
  return enregistrerEvenements(tx, nouveaux);
}
