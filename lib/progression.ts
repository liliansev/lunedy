import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettreProgression } from "@/lib/declencheurs-automatisations";
import { enregistrerEvenements } from "@/lib/evenements-automatisations";
import { cleVerrouFin, envoyerApresLaReponse, reserverMessagesFin } from "@/lib/fin";
import { leconsComptees } from "@/lib/lecons-comptees";

// Passe la leçon en terminée et valide le jalon du module s'il ne reste rien à faire. Le module (ou la formation) ainsi
// terminé envoie son message de fin, s'il en a un (lib/fin.ts), après la réponse, et déclenche ses automatisations
// « module terminé » et « formation terminée » (lib/automatisations.ts) : leurs événements sont écrits dans la même
// transaction (une seule fois par élève et par module ou formation, clé d'unicité), appliqués après la réponse. De même
// pour les seuils de progression de la formation que cette leçon fait franchir (« progression atteinte »).
// `messagesFin: false` : la leçon est validée par une modification de l'administration (étape de check-list
// supprimée), pas par l'élève ; aucun message de fin ne part, aucune automatisation ne se déclenche.
export async function marquerTerminee(userId: string, lecon: { id: string; moduleId: string }, { messagesFin = true }: { messagesFin?: boolean } = {}) {
  const maintenant = new Date();
  const { moduleTermine, evenements } = await prisma.$transaction(async (tx) => {
    const rien = { moduleTermine: false, evenements: [] as string[] };
    // Deux leçons du même module terminées en même temps (deux onglets) passent l'une après l'autre : la seconde voit
    // la première, et le module fini valide son jalon.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`progression:${userId}:${lecon.moduleId}`}))`;
    // Déjà terminée (bouton puis lecteur à 90 %, par exemple) : on garde la première date et on ne journalise pas deux fois.
    const existante = await tx.progression.findUnique({ where: { userId_leconId: { userId, leconId: lecon.id } }, select: { statut: true } });
    if (existante?.statut === "TERMINEE") return rien;

    await tx.progression.upsert({
      where: { userId_leconId: { userId, leconId: lecon.id } },
      create: { userId, leconId: lecon.id, statut: "TERMINEE", termineeLe: maintenant },
      update: { statut: "TERMINEE", termineeLe: maintenant },
    });
    await tx.activite.create({ data: { userId, type: "lecon.terminee", details: { leconId: lecon.id } } });
    const seuils = messagesFin ? await evenementsDeProgression(tx, userId, lecon) : [];

    // Le jalon d'un module se valide seul quand toutes ses autres leçons publiées sont terminées.
    const restantes = await tx.lecon.count({
      where: {
        moduleId: lecon.moduleId,
        statut: "PUBLIEE",
        type: { not: "JALON" },
        progressions: { none: { userId, statut: "TERMINEE" } },
      },
    });
    if (restantes > 0) return { moduleTermine: false, evenements: seuils };
    const jalons = await tx.lecon.findMany({ where: { moduleId: lecon.moduleId, type: "JALON", statut: "PUBLIEE" }, select: { id: true } });
    for (const jalon of jalons) {
      await tx.progression.upsert({
        where: { userId_leconId: { userId, leconId: jalon.id } },
        create: { userId, leconId: jalon.id, statut: "TERMINEE", termineeLe: maintenant },
        update: { statut: "TERMINEE", termineeLe: maintenant },
      });
    }
    if (!messagesFin) return { moduleTermine: true, evenements: [] };
    // Les événements d'automatisations, dans un point de sauvegarde : une erreur ici annule seulement eux (journalisée),
    // jamais la leçon terminée. Le tour ne les rattrape pas : le module reste fini, ses automatisations ne partent pas
    // pour cette fois (le journal du serveur le dit).
    await tx.$executeRawUnsafe("SAVEPOINT evenements_fin");
    try {
      const evenements = await evenementsDeFin(tx, userId, lecon.moduleId);
      await tx.$executeRawUnsafe("RELEASE SAVEPOINT evenements_fin");
      return { moduleTermine: true, evenements: [...seuils, ...evenements] };
    } catch (erreur) {
      await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT evenements_fin");
      console.error(`[progression] événements de fin non écrits (élève ${userId}, module ${lecon.moduleId}) : la leçon reste terminée, les automatisations de fin ne partiront pas`, erreur);
      return { moduleTermine: true, evenements: seuils };
    }
  });
  appliquerApresLaReponse(evenements, "progression");
  if (!moduleTermine || !messagesFin) return;

  // Après le commit, à part : la réservation des messages de fin ne doit jamais empêcher la leçon d'être terminée. Les
  // contraintes uniques de MessageFin (et `skipDuplicates`) gardent l'idempotence : deux onglets qui finissent le module
  // en même temps ne réservent qu'une ligne. Une réservation en échec ne sera pas retentée (journalisée ici).
  try {
    envoyerApresLaReponse(await reserverMessagesFin(userId, lecon.moduleId));
  } catch (erreur) {
    console.error(`[fin] messages de fin non réservés (élève ${userId}, module ${lecon.moduleId}, leçon ${lecon.id}) : la leçon reste terminée`, erreur);
  }
}

// Module fini (au moins une leçon comptée, jalons exclus, comme lib/fin.ts) ; la formation aussi s'il ne lui reste aucune
// leçon comptée (lib/lecons-comptees.ts : modules optionnels exclus). Verrou par élève et par formation (celui des messages de fin) : deux modules finis en même temps passent
// l'un après l'autre, le second voit la formation finie.
async function evenementsDeFin(tx: Prisma.TransactionClient, userId: string, moduleId: string) {
  const mod = await tx.module.findUnique({ where: { id: moduleId }, select: { formationId: true } });
  if (!mod) return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cleVerrouFin(userId, mod.formationId)}))`;
  const comptees = await tx.lecon.count({ where: { moduleId, statut: "PUBLIEE", type: { not: "JALON" } } });
  if (!comptees) return [];
  // La formation se termine sans ses modules optionnels (bonus) : finir l'un d'eux après coup ne la refinit pas (clé).
  const formationRestante = await tx.lecon.count({
    where: { ...leconsComptees({ formationId: mod.formationId }), progressions: { none: { userId, statut: "TERMINEE" } } },
  });
  return enregistrerEvenements(tx, [
    { type: "MODULE_TERMINE", userId, sourceId: moduleId, cle: `module-termine:${moduleId}:${userId}`, origine: "module terminé" },
    ...(!formationRestante
      ? [{ type: "FORMATION_TERMINEE" as const, userId, sourceId: mod.formationId, cle: `formation-terminee:${mod.formationId}:${userId}`, origine: "formation terminée" }]
      : []),
  ]);
}

// Seuils de progression de la formation (25, 50, 75 %… : automatisations « progression atteinte ») que cette leçon fait
// franchir, calculés par emettreProgression (lib/declencheurs-automatisations.ts, dans son point de sauvegarde) comme
// l'élève voit son pourcentage. Pour ne pas ralentir chaque leçon terminée : une seule requête tant qu'aucune
// automatisation active de la formation n'attend de seuil (mêmes critères qu'emettreProgression). Une simple lecture
// hors point de sauvegarde : si elle échoue, c'est que la connexion ou la transaction elle-même a lâché. Sinon, sous le
// verrou par élève et par formation (celui des messages de fin) : deux leçons de modules différents terminées en même
// temps passent l'une après l'autre, et la seconde compte la première (un seuil franchi à deux n'est pas manqué).
async function evenementsDeProgression(tx: Prisma.TransactionClient, userId: string, lecon: { id: string; moduleId: string }) {
  const attendue = await tx.automatisation.findFirst({
    where: { active: true, declencheur: "PROGRESSION_ATTEINTE", seuil: { not: null }, formationSource: { modules: { some: { id: lecon.moduleId } } } },
    select: { formationSourceId: true },
  });
  if (!attendue?.formationSourceId) return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cleVerrouFin(userId, attendue.formationSourceId)}))`;
  return emettreProgression(tx, { userId, leconId: lecon.id });
}
