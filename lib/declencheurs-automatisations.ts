import "server-only";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { enregistrerEvenements, type EvenementACreer, type SourcesEvenement } from "@/lib/evenements-automatisations";
import { compteeDansLaFormation, leconsComptees } from "@/lib/lecons-comptees";

// Déclencheurs d'automatisations émis par leur domaine (extension du 2026-11-02) : livrable déposé ou corrigé, seuil de
// progression atteint, paiement échoué, présence ou absence à un live, question posée sous une leçon, N essais échoués à
// un quiz. Contrat (écrit pour les domaines émetteurs) :
// - chaque fonction s'appelle DANS la transaction interactive de sa cause (`prisma.$transaction(async (tx) => …)`), après
//   l'écriture de la cause, avec le `tx` de cette transaction : l'événement part avec elle ou pas du tout ;
// - elle ne lève jamais (sauf `strict: true`) : son travail passe dans un point de sauvegarde, une erreur l'annule seul,
//   journalisée, et la cause est gardée ; avec `strict`, l'erreur remonte et annule la cause (un webhook Stripe qui veut
//   être rejoué, par exemple) ;
// - rien n'est écrit sans automatisation active qui l'attend (enregistrerEvenements) ; la clé d'unicité garantit une
//   seule fois par cause ;
// - elle rend les identifiants des événements écrits : après le commit, `appliquerApresLaReponse(ids)` les applique
//   (après la réponse dans une requête, tout de suite ailleurs). Ce qui n'est pas appliqué reste en attente : le tour
//   d'une minute le rejoue.
// Les comptes d'aperçu ne déclenchent rien (vérifié par le moteur). Sans import du moteur (pas de boucle d'imports).

export type OptionsEmission = {
  // Faux par défaut : une erreur d'écriture de l'événement est journalisée et n'annule pas la cause
  strict?: boolean;
  // Ce qui l'a lancée, pour le journal et la fiche élève (par défaut, le nom du déclencheur)
  origine?: string;
};

// Le travail d'une émission, dans un point de sauvegarde de la transaction de la cause : une erreur n'annule que lui.
async function dansPointDeSauvegarde(tx: Prisma.TransactionClient, nom: string, options: OptionsEmission, travail: () => Promise<string[]>): Promise<string[]> {
  if (options.strict) return travail();
  const point = `auto_${nom}`;
  await tx.$executeRawUnsafe(`SAVEPOINT ${point}`);
  try {
    const ids = await travail();
    await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${point}`);
    return ids;
  } catch (erreur) {
    await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${point}`);
    console.error(`[automatisations] événement ${nom} non écrit : la cause est gardée, ses automatisations ne partiront pas`, erreur);
    return [];
  }
}

const evenement = (e: Omit<EvenementACreer, "donnees"> & { sources: SourcesEvenement; libelle: string; donnees?: Prisma.InputJsonObject }): EvenementACreer => {
  const { sources, libelle, donnees, ...reste } = e;
  return { ...reste, donnees: { ...donnees, sources: sources as Prisma.InputJsonObject, libelle } };
};

// ---------- Livrable déposé, livrable corrigé ----------

// À appeler juste après la création du dépôt (LIVRABLE_DEPOSE) ou sa première correction (LIVRABLE_CORRIGE, pas une
// retouche du retour). Une fois par dépôt et par type. Source d'une automatisation : la leçon atelier, ou sa formation.
export async function emettreLivrable(tx: Prisma.TransactionClient, { type, depotId }: { type: "LIVRABLE_DEPOSE" | "LIVRABLE_CORRIGE"; depotId: string }, options: OptionsEmission = {}) {
  return dansPointDeSauvegarde(tx, "livrable", options, async () => {
    const depot = await tx.depotAtelier.findUnique({
      where: { id: depotId },
      select: { userId: true, leconId: true, lecon: { select: { titre: true, module: { select: { formationId: true } } } } },
    });
    if (!depot) return [];
    return enregistrerEvenements(tx, [
      evenement({
        type,
        userId: depot.userId,
        sourceId: depot.leconId,
        sources: { lecon: depot.leconId, formation: depot.lecon.module.formationId },
        libelle: depot.lecon.titre,
        donnees: { depotId, leconId: depot.leconId },
        cle: `${type === "LIVRABLE_DEPOSE" ? "livrable-depose" : "livrable-corrige"}:${depotId}`,
        origine: options.origine ?? (type === "LIVRABLE_DEPOSE" ? "livrable déposé" : "livrable corrigé"),
      }),
    ]);
  });
}

// ---------- Seuil de progression atteint ----------

// Pourcentage d'une formation tel que l'élève le voit (lib/compte.ts) : leçons publiées terminées sur leçons publiées,
// jalons exclus, arrondi à l'unité.
const pourcentage = (terminees: number, total: number) => (total ? Math.round((terminees / total) * 100) : 0);

// À appeler dans la transaction qui passe une leçon en terminée (marquerTerminee), après l'écriture de la progression.
// Pour chaque seuil d'une automatisation active de la formation (25, 50, 75 % ou une autre valeur) que CETTE leçon fait
// franchir (avant < seuil ≤ après), un événement ; une fois par membre, formation et seuil (clé). Rien du passé : une
// automatisation créée après qu'un membre a dépassé son seuil ne part pas pour lui.
export async function emettreProgression(tx: Prisma.TransactionClient, { userId, leconId }: { userId: string; leconId: string }, options: OptionsEmission = {}) {
  return dansPointDeSauvegarde(tx, "progression", options, async () => {
    const lecon = await tx.lecon.findUnique({
      where: { id: leconId },
      select: { statut: true, type: true, module: { select: { formationId: true, optionnel: true, formation: { select: { titre: true } } } } },
    });
    if (!lecon) return [];
    const formationId = lecon.module.formationId;
    const seuils = await tx.automatisation.findMany({
      where: { active: true, declencheur: "PROGRESSION_ATTEINTE", formationSourceId: formationId, seuil: { not: null } },
      select: { seuil: true },
      distinct: ["seuil"],
    });
    if (!seuils.length) return [];
    // Comme le pourcentage de l'élève : jalons et modules optionnels (bonus) exclus (lib/lecons-comptees.ts)
    const comptees = leconsComptees({ formationId });
    const [total, terminees] = await Promise.all([
      tx.lecon.count({ where: comptees }),
      tx.lecon.count({ where: { ...comptees, progressions: { some: { userId, statut: "TERMINEE" } } } }),
    ]);
    const compte = lecon.statut === "PUBLIEE" && compteeDansLaFormation({ type: lecon.type, optionnel: lecon.module.optionnel });
    const apres = pourcentage(terminees, total);
    const avant = pourcentage(compte ? Math.max(0, terminees - 1) : terminees, total);
    const franchis = seuils.map((s) => s.seuil!).filter((s) => avant < s && s <= apres);
    return enregistrerEvenements(
      tx,
      franchis.map((seuil) =>
        evenement({
          type: "PROGRESSION_ATTEINTE",
          userId,
          sourceId: formationId,
          sources: { formation: formationId },
          libelle: lecon.module.formation.titre,
          donnees: { seuil, pourcent: apres, leconId },
          cle: `progression:${formationId}:${userId}:${seuil}`,
          origine: options.origine ?? `${seuil} % de la formation`,
        }),
      ),
    );
  });
}

// ---------- Paiement échoué ----------

// À appeler quand un prélèvement d'abonnement ou une échéance d'un paiement en plusieurs fois échoue (facture Stripe
// impayée), avec l'abonnement et la facture. Un événement par membre dont des accès sont payés par cet abonnement, une
// fois par facture (clé) même si Stripe signale plusieurs échecs de la même facture. Source d'une automatisation : l'un
// des groupes de ces accès, ou l'offre qui les a donnés. Rien si aucun accès n'est relié à l'abonnement.
export async function emettrePaiementEchoue(
  tx: Prisma.TransactionClient,
  { abonnementStripeId, factureId, montantCentimes, tentative }: { abonnementStripeId: string; factureId: string; montantCentimes?: number | null; tentative?: number | null },
  options: OptionsEmission = {},
) {
  return dansPointDeSauvegarde(tx, "paiement", options, async () => {
    const acces = await tx.acces.findMany({
      where: { abonnementStripeId },
      select: { userId: true, tagId: true, offreId: true, tag: { select: { nom: true } }, offre: { select: { nom: true } } },
    });
    const parMembre = new Map<string, typeof acces>();
    for (const a of acces) parMembre.set(a.userId, [...(parMembre.get(a.userId) ?? []), a]);
    return enregistrerEvenements(
      tx,
      [...parMembre].map(([userId, siens]) => {
        const offre = siens.find((a) => a.offreId);
        const groupes = [...new Set(siens.map((a) => a.tagId))];
        return evenement({
          type: "PAIEMENT_ECHOUE",
          userId,
          sourceId: offre?.offreId ?? groupes[0]!,
          sources: { groupes, ...(offre?.offreId ? { offre: offre.offreId } : {}) },
          libelle: offre?.offre?.nom ?? siens[0]!.tag.nom,
          donnees: { factureId, abonnementStripeId, montantCentimes: montantCentimes ?? null, tentative: tentative ?? null },
          cle: `paiement-echoue:${factureId}:${userId}`,
          origine: options.origine ?? `paiement échoué (${factureId})`,
        });
      }),
    );
  });
}

// ---------- Présence ou absence à un live ----------

// À appeler quand une présence est notée (« Rejoindre » ou case cochée par l'admin : LIVE_PRESENT) ou qu'une absence est
// notée (case décochée par l'admin : LIVE_ABSENT). Une fois par live, membre et type (clé). Source d'une automatisation :
// le live, ou l'un des groupes de son public.
export async function emettrePresenceLive(
  tx: Prisma.TransactionClient,
  { type, userId, evenementId }: { type: "LIVE_PRESENT" | "LIVE_ABSENT"; userId: string; evenementId: string },
  options: OptionsEmission = {},
) {
  return dansPointDeSauvegarde(tx, "presence", options, async () => {
    const live = await tx.evenement.findUnique({ where: { id: evenementId }, select: { titre: true, tags: { select: { id: true } } } });
    if (!live) return [];
    return enregistrerEvenements(tx, [
      evenement({
        type,
        userId,
        sourceId: evenementId,
        sources: { live: evenementId, groupes: live.tags.map((t) => t.id) },
        libelle: live.titre,
        donnees: { evenementId },
        cle: `${type === "LIVE_PRESENT" ? "live-present" : "live-absent"}:${evenementId}:${userId}`,
        origine: options.origine ?? (type === "LIVE_PRESENT" ? "présence à un live" : "absence à un live"),
      }),
    ]);
  });
}

// ---------- Question posée sous une leçon ----------

// À appeler juste après la création d'un commentaire, quel qu'il soit : seule une question d'élève (premier message d'un
// fil, `parentId` vide, auteur non administrateur, pas « équipe ») écrit un événement. Une fois par question (clé).
// Source d'une automatisation : la formation de la leçon.
export async function emettreQuestionPosee(tx: Prisma.TransactionClient, { commentaireId }: { commentaireId: string }, options: OptionsEmission = {}) {
  return dansPointDeSauvegarde(tx, "question", options, async () => {
    const c = await tx.commentaire.findUnique({
      where: { id: commentaireId },
      select: {
        userId: true,
        parentId: true,
        equipe: true,
        leconId: true,
        user: { select: { role: true } },
        lecon: { select: { titre: true, module: { select: { formationId: true } } } },
      },
    });
    if (!c || !c.userId || c.parentId || c.equipe || c.user?.role === "ADMIN") return [];
    return enregistrerEvenements(tx, [
      evenement({
        type: "QUESTION_POSEE",
        userId: c.userId,
        sourceId: c.lecon.module.formationId,
        sources: { formation: c.lecon.module.formationId, lecon: c.leconId },
        libelle: c.lecon.titre,
        donnees: { commentaireId, leconId: c.leconId },
        cle: `question:${commentaireId}`,
        origine: options.origine ?? "question posée",
      }),
    ]);
  });
}

// ---------- Quiz échoué ----------

// À appeler juste après l'écriture d'une tentative de quiz ratée (`reussie` faux). Compte les essais ratés du membre à
// ce quiz (celui-ci compris) : un événement porte ce nombre, et une automatisation réglée sur N essais part à la N-ième
// tentative ratée, une seule fois par membre, quiz et N (clé). Source d'une automatisation : la leçon quiz, ou sa
// formation.
export async function emettreQuizEchoue(tx: Prisma.TransactionClient, { userId, leconId }: { userId: string; leconId: string }, options: OptionsEmission = {}) {
  return dansPointDeSauvegarde(tx, "quiz", options, async () => {
    const [lecon, essais] = await Promise.all([
      tx.lecon.findUnique({ where: { id: leconId }, select: { titre: true, module: { select: { formationId: true } } } }),
      tx.tentativeQuiz.count({ where: { userId, leconId, reussie: false } }),
    ]);
    if (!lecon || !essais) return [];
    return enregistrerEvenements(tx, [
      evenement({
        type: "QUIZ_ECHOUE",
        userId,
        sourceId: leconId,
        sources: { lecon: leconId, formation: lecon.module.formationId },
        libelle: lecon.titre,
        donnees: { essais, leconId },
        cle: `quiz-echoue:${leconId}:${userId}:${essais}`,
        origine: options.origine ?? `${essais} essai${essais > 1 ? "s" : ""} raté${essais > 1 ? "s" : ""} au quiz`,
      }),
    ]);
  });
}

// ---------- Après le commit ----------

// Applique les événements écrits, après la réponse dans une requête (la cause ne doit pas attendre un appel d'URL), tout
// de suite ailleurs (script, tâche de fond, webhook hors `after`). Ne lève jamais : ce qui échoue reste en attente et le
// tour d'une minute le rejoue.
export function appliquerApresLaReponse(ids: string[], contexte = "automatisations") {
  if (!ids.length) return;
  const lancer = () =>
    import("@/lib/automatisations")
      .then(({ traiterEvenements }) => traiterEvenements(ids))
      .catch((erreur: unknown) => console.error(`[${contexte}] automatisations non appliquées (${ids.join(", ")}), le tour les reprendra`, erreur));
  try {
    after(lancer);
  } catch {
    void lancer();
  }
}
