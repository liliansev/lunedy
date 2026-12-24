import "server-only";
import type Stripe from "stripe";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { accesActif, appliquerEvenementsAcces } from "@/lib/acces";
import { accesEnCours } from "@/lib/acces-en-cours";
import { evenementsAccesDonne } from "@/lib/evenements-automatisations";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { alerterAdmin, echeancesDeLAbonnement, messageCourt, planifierEcheances, stripeIndisponible } from "@/lib/offres";
import { organismeCourant } from "@/lib/organisme/contexte";
import { clientStripe } from "@/lib/stripe";

import { CLE_TAG_LAB } from "@/lib/validations/acces";

export { CLE_TAG_LAB };

const date = (secondes: number | null | undefined) => (secondes ? new Date(secondes * 1000) : null);

// Tous les prix du produit Lab comptent (mensuel à 9 €, ancien prix à 29 €, prix à venir).
const produitDuPrix = (prix: Stripe.Price) => (typeof prix.product === "string" ? prix.product : prix.product.id);
// Le Lab n'existe que pour l'organisme unique : un compte relié par Connect n'a pas de Lab.
export const estAbonnementLab = (abonnement: Stripe.Subscription) =>
  organismeCourant().unique &&
  Boolean(env.STRIPE_LAB_PRODUCT_ID) &&
  abonnement.items.data.some((item) => produitDuPrix(item.price) === env.STRIPE_LAB_PRODUCT_ID);

// En essai (trialing), l'abonnement court : l'accès reste ouvert. Un essai qui finit sans paiement : supprimé (canceled),
// ou mis en pause (paused) si l'abonnement n'a pas de moyen de paiement ; dans les deux cas l'accès se ferme, et une
// pause levée plus tard le rouvre comme un impayé réglé.
const TERMINES = ["canceled", "unpaid", "incomplete_expired", "paused"];
export const abonnementTermine = (abonnement: Stripe.Subscription, supprime: boolean) => supprime || TERMINES.includes(abonnement.status);
// Fins sans retour (un impayé, lui, redevient actif si la facture est réglée).
const DEFINITIFS = ["canceled", "incomplete_expired"];
const finDefinitive = (abonnement: Stripe.Subscription, supprime: boolean) => supprime || DEFINITIFS.includes(abonnement.status);

// Date d'arrêt d'un abonnement terminé : sa fin réelle chez Stripe. Un impayé définitif (unpaid) n'en a pas : l'accès se
// ferme au premier événement qui le dit, et les suivants (ou un rattrapage rejoué) ne déplacent plus cette date.
function dateDArret(abonnement: Stripe.Subscription, finActuelle: Date | null) {
  const fin = date(abonnement.ended_at);
  if (fin) return fin;
  const maintenant = new Date();
  return finActuelle && finActuelle <= maintenant ? finActuelle : maintenant;
}

// Arrêt programmé de l'abonnement (résiliation, ou fin des échéances) ; null s'il continue.
function arretProgramme(abonnement: Stripe.Subscription): Date | null {
  if (abonnement.cancel_at) return date(abonnement.cancel_at);
  if (abonnement.cancel_at_period_end) {
    const finsDePeriode = abonnement.items.data.map((item) => item.current_period_end).filter((s) => Number.isFinite(s));
    // Sans date de période (version d'API de l'endpoint trop ancienne), mieux vaut échouer que laisser l'accès ouvert.
    if (!finsDePeriode.length) throw new Error(`Abonnement ${abonnement.id} : aucune date de fin de période dans l'événement.`);
    return date(Math.max(...finsDePeriode));
  }
  return null;
}

// Date à laquelle l'accès doit se fermer ; null = l'abonnement continue.
function finDAcces(abonnement: Stripe.Subscription, supprime: boolean, finActuelle: Date | null): Date | null {
  if (abonnementTermine(abonnement, supprime)) return dateDArret(abonnement, finActuelle);
  return arretProgramme(abonnement);
}

// Paiement en plusieurs fois (lib/offres.ts) : l'abonnement s'arrête de lui-même à `prevue`, la date posée en
// cancel_at après l'achat. Arrêté à partir de deux jours avant, il est candidat au solde (`solde`) : payé en entier si
// sa dernière facture l'est (refusDuSolde), l'accès reste alors ouvert à vie. Arrêté plus tôt (résiliation dans le
// portail, impayé), ou à la date prévue sans que la dernière échéance soit payée, l'accès se ferme comme pour un
// abonnement, à la date d'arrêt (`fin`). Notre cancel_at ne donne pas de fin à l'accès ; une résiliation programmée
// plus tôt par l'élève, si. Plus aucun arrêt programmé (l'élève a annulé sa résiliation dans le portail, qui efface
// aussi le nôtre) : `replanifier`.
const MARGE_SOLDE_MS = 2 * 86_400_000;

function finDesEcheances(abonnement: Stripe.Subscription, supprime: boolean, prevue: Date, finActuelle: Date | null) {
  const seuil = prevue.getTime() - MARGE_SOLDE_MS;
  if (abonnementTermine(abonnement, supprime)) {
    const arret = dateDArret(abonnement, finActuelle);
    // Un impayé ne solde jamais, même tard.
    const solde = (supprime || abonnement.status === "canceled") && arret.getTime() >= seuil;
    return { fin: arret, solde, replanifier: false };
  }
  const arret = arretProgramme(abonnement);
  if (!arret) return { fin: null, solde: false, replanifier: true };
  return { fin: arret.getTime() >= seuil ? null : arret, solde: false, replanifier: false };
}

// Arrêts décidés par Stripe pour un défaut de paiement (relances épuisées, paiement contesté) : jamais un solde.
const ARRETS_IMPAYES = ["payment_failed", "payment_disputed"];

// Pourquoi un abonnement arrêté à la date prévue n'est pas payé en entier, ou null s'il l'est. Notre cancel_at arrête
// aussi un abonnement resté past_due (dernière échéance refusée, relances encore en cours : Stripe les abandonne à
// l'arrêt) : seule la dernière facture fait la différence. L'abonnement est relu chez Stripe (l'événement peut dater
// d'avant un règlement) ; une erreur de lecture remonte (500, Stripe réessaie l'événement), et sans clé l'événement
// échoue aussi plutôt que de solder ou de fermer à l'aveugle.
async function refusDuSolde(abonnementId: string) {
  const stripe = clientStripe();
  if (!stripe) throw new Error(`Abonnement ${abonnementId} : aucune clé Stripe pour vérifier que la dernière échéance est payée.`);
  const actuel = await stripe.subscriptions.retrieve(abonnementId, { expand: ["latest_invoice"] });
  const facture = typeof actuel.latest_invoice === "string" ? null : actuel.latest_invoice;
  const motifArret = actuel.cancellation_details?.reason ?? null;
  const constat = { facture: facture?.id ?? null, statutFacture: facture?.status ?? null, motifArret };
  if (motifArret && ARRETS_IMPAYES.includes(motifArret)) return { raison: "arret_pour_impaye" as const, ...constat };
  if (facture?.status !== "paid") return { raison: "derniere_echeance_impayee" as const, ...constat };
  return null;
}

// Paiement en plusieurs fois dont la date d'arrêt ne peut pas être posée chez Stripe (échec durable de
// planifierEcheances au paiement ou de la réparation) : sans elle, l'élève serait prélevé au-delà de la dernière
// échéance. Chaque accès de l'abonnement le note sur la fiche élève (« echeances.non_planifiees », une fois par
// abonnement) et l'équipe reçoit une alerte, une fois (clé « echeances/<abonnement> ») : poser la date d'arrêt à la main
// dans Stripe. `prevue` : la date à poser, si elle est connue ; sinon `nbEcheances` la décrit (n mois après le début).
// Ne lève jamais : le traitement de l'événement continue.
export async function signalerEcheancesNonPlanifiees(
  abonnementId: string,
  raison: string,
  { prevue = null, nbEcheances = null }: { prevue?: Date | null; nbEcheances?: number | null } = {},
) {
  try {
    const acces = await prisma.acces.findMany({
      where: { abonnementStripeId: abonnementId },
      select: { userId: true, tag: { select: { nom: true } }, offre: { select: { id: true, nom: true } }, user: { select: { name: true, email: true } } },
    });
    const deja = await prisma.activite.findFirst({
      where: { type: "echeances.non_planifiees", details: { path: ["abonnement"], equals: abonnementId } },
      select: { id: true },
    });
    if (acces.length && !deja) {
      await prisma.activite.createMany({
        data: acces.map((a) => ({
          userId: a.userId,
          type: "echeances.non_planifiees",
          details: {
            tag: a.tag.nom,
            offre: a.offre?.nom ?? null,
            abonnement: abonnementId,
            raison,
            ...(prevue ? { echeancesFinPrevue: prevue.toISOString() } : {}),
          },
        })),
      });
    }
    const offre = acces.find((a) => a.offre)?.offre ?? null;
    const eleves = [...new Map(acces.map((a) => [a.userId, `${a.user.name} (${a.user.email})`])).values()];
    const test = env.STRIPE_SECRET_KEY?.includes("_test_") ?? false;
    const datePrevue = prevue ? prevue.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" }) : null;
    const quand = datePrevue
      ? `au ${datePrevue} (heure de Paris)`
      : nbEcheances
        ? `${nbEcheances} mois jour pour jour après le début de l’abonnement`
        : "à la fin de la dernière échéance";
    await alerterAdmin(
      `echeances/${abonnementId}`,
      emailAlerteAdmin({
        sujet: "date d’arrêt d’un paiement en plusieurs fois non posée",
        resume: `Le LMS n’a pas pu poser chez Stripe la date d’arrêt d’un paiement en plusieurs fois${offre ? ` de l’offre ${offre.nom}` : ""} : sans elle, l’élève serait prélevé au-delà de sa dernière échéance.`,
        faits: [
          ["Offre", offre?.nom],
          ["Élève", eleves.join(", ") || null],
          ["Abonnement Stripe", abonnementId],
          ["Date d’arrêt prévue", datePrevue ? `${datePrevue} (heure de Paris)` : null],
          ["Erreur", raison],
        ],
        aFaire: `posez la date d’arrêt dans Stripe (l’abonnement, Actions, Annuler l’abonnement, à une date personnalisée) ${quand}, sans calcul au prorata. L’accès de l’élève ne change pas.`,
        lien: { libelle: "Ouvrir l’abonnement dans Stripe", url: `https://dashboard.stripe.com/${test ? "test/" : ""}subscriptions/${abonnementId}` },
      }),
    );
  } catch (erreur) {
    console.error(`[lab] échéances : abonnement ${abonnementId} non signalé à l'équipe`, erreur);
  }
}

// Paiement en plusieurs fois dont la date d'arrêt n'a jamais été enregistrée (planifierEcheances en échec au paiement) :
// sans elle, l'élève serait prélevé sans fin. Chaque événement d'abonnement la retente (planifierEcheances est
// idempotente, relit l'abonnement chez Stripe et l'écrit sur tous ses accès). Une panne passagère de Stripe remonte
// (500, Stripe réessaie) ; un échec durable (périodes hors de la grille mensuelle, clé sans droit) est journalisé,
// signalé (fiche élève, alerte à l'équipe, une fois) et l'événement s'applique selon les règles d'un abonnement, en
// attendant le suivant.
async function reparerEcheances(abonnementId: string, nbEcheances: number) {
  try {
    const { fin, pose } = await planifierEcheances(abonnementId, nbEcheances);
    console.info(
      `[lab] échéances : arrêt de l'abonnement ${abonnementId} réparé au ${fin.toISOString()}${pose ? "" : " (déjà arrêté ou résilié plus tôt, rien de posé chez Stripe)"}.`,
    );
    return fin;
  } catch (erreur) {
    if (stripeIndisponible(erreur)) throw erreur;
    console.error(`[lab] échéances : arrêt de l'abonnement ${abonnementId} toujours pas planifié`, erreur);
    await signalerEcheancesNonPlanifiees(abonnementId, messageCourt(erreur), { nbEcheances });
    return null;
  }
}

// Remet la fin des échéances chez Stripe si plus rien n'arrête l'abonnement. L'état est relu chez Stripe : l'événement
// peut dater d'avant une résiliation de l'élève, qu'il ne faut pas écraser. Une panne passagère de Stripe remonte (500,
// Stripe réessaie) ; un échec durable (pas de clé, refus de Stripe, abonnement encore actif après la date prévue) est
// signalé comme une date jamais posée, et l'événement s'applique.
async function replanifierEcheances(abonnementId: string, prevue: Date) {
  const stripe = clientStripe();
  if (!stripe) {
    console.error(`[lab] échéances : abonnement ${abonnementId} sans date d'arrêt, et aucune clé Stripe pour la reposer.`);
    await signalerEcheancesNonPlanifiees(abonnementId, "aucune clé Stripe sur le serveur pour reposer la date d’arrêt", { prevue });
    return;
  }
  const actuel = await stripe.subscriptions.retrieve(abonnementId);
  const secondes = Math.round(prevue.getTime() / 1000);
  if (actuel.cancel_at || actuel.cancel_at_period_end || !["active", "trialing", "past_due"].includes(actuel.status)) return;
  if (prevue.getTime() <= Date.now()) {
    console.error(`[lab] échéances : abonnement ${abonnementId} toujours actif après sa dernière échéance prévue (${prevue.toISOString()}).`);
    await signalerEcheancesNonPlanifiees(abonnementId, "abonnement toujours actif après sa dernière échéance prévue", { prevue });
    return;
  }
  try {
    await stripe.subscriptions.update(abonnementId, { cancel_at: secondes, proration_behavior: "none" });
  } catch (erreur) {
    if (stripeIndisponible(erreur)) throw erreur;
    console.error(`[lab] échéances : arrêt de l'abonnement ${abonnementId} non reposé`, erreur);
    await signalerEcheancesNonPlanifiees(abonnementId, messageCourt(erreur), { prevue });
    return;
  }
  console.info(`[lab] échéances : arrêt de l'abonnement ${abonnementId} reposé au ${prevue.toISOString()}.`);
}

// Échéances payées en entier : l'accès a été détaché de son abonnement (il vaut alors un accès à vie) et l'activité
// « acces.solde » garde l'abonnement. Les événements qui arrivent encore pour cet abonnement n'ont plus rien à faire.
async function echeancesSoldees(abonnementId: string) {
  return Boolean(
    await prisma.activite.findFirst({ where: { type: "acces.solde", details: { path: ["abonnement"], equals: abonnementId } }, select: { id: true } }),
  );
}

// Sans clé Stripe, l'e-mail d'un client n'est lisible que si l'événement contient le client complet.
async function emailDuClient(client: Stripe.Subscription["customer"]) {
  const stripe = clientStripe();
  if (typeof client === "string" && !stripe) return null;
  const objet = typeof client === "string" ? await stripe!.customers.retrieve(client) : client;
  return "deleted" in objet && objet.deleted ? null : (objet.email?.toLowerCase() ?? null);
}

// Ce que paie un abonnement suivi par le webhook : le Lab (son abonnement d'origine, un accès), ou une offre vendue
// depuis l'admin (lib/offres.ts), dont chaque achat ouvre un accès par tag, tous reliés au même abonnement.
export type VenteAbonnement = { lab: true } | { lab: false; offreId: string; nom: string };

const libelleVente = (vente: VenteAbonnement) => (vente.lab ? CLE_TAG_LAB : vente.nom);

// Retrouve les accès reliés à l'abonnement. Une offre n'a pas d'autre chemin : ses accès naissent du paiement, déjà
// reliés. Pour le Lab, à défaut, prend l'accès Lab actif qui n'est relié à aucun abonnement (achat ou import Circle,
// jamais un accès offert à la main) : d'abord celui dont la référence d'achat est l'abonnement (l'automatisation de vente
// peut l'envoyer), puis celui du même e-mail. La référence d'achat n'est jamais modifiée : l'API d'accès reste
// idempotente.
async function accesDeLAbonnement(abonnement: Stripe.Subscription, vente: VenteAbonnement) {
  const relies = await prisma.acces.findMany({ where: { abonnementStripeId: abonnement.id }, orderBy: { createdAt: "asc" } });
  if (relies.length || !vente.lab) return relies;

  const libres = { tag: { cle: CLE_TAG_LAB }, abonnementStripeId: null, origine: { not: "MANUEL" as const }, ...accesActif() };
  const parReference = await prisma.acces.findFirst({ where: { ...libres, reference: abonnement.id } });
  if (parReference) return [await prisma.acces.update({ where: { id: parReference.id }, data: { abonnementStripeId: abonnement.id } })];

  const email = await emailDuClient(abonnement.customer);
  if (!email) return [];
  const candidat = await prisma.acces.findFirst({ where: { ...libres, user: { email } }, orderBy: { createdAt: "desc" } });
  if (!candidat) return [];
  return [await prisma.acces.update({ where: { id: candidat.id }, data: { abonnementStripeId: abonnement.id } })];
}

// Accès actif de l'élève au Lab, pour sa carte sur l'accueil ; null s'il n'en a pas. `fin` : abonnement résilié ou
// accès daté, qui se ferme à cette date ; null tant que l'abonnement court (sa date de renouvellement n'est pas stockée).
export async function accesLabActif(userId: string): Promise<{ fin: Date | null } | null> {
  const acces = (await accesEnCours(userId)).filter((a) => a.tag.cle === CLE_TAG_LAB);
  if (!acces.length) return null;
  const fins = acces.map((a) => a.fin);
  return { fin: fins.some((f) => !f) ? null : new Date(Math.max(...fins.map((f) => f!.getTime()))) };
}

// Applique un événement d'abonnement aux accès qu'il paie : celui du Lab, ou ceux d'une offre vendue en abonnement (ou
// en plusieurs fois) par lien de paiement, un par tag. Ces accès partagent l'abonnement : même fin, même résiliation,
// mêmes échéances payées en entier ou refusées ; chacun garde sa trace (date du dernier événement appliqué, activité).
export async function synchroniserAbonnement(abonnement: Stripe.Subscription, supprime: boolean, evenementLe: Date, vente: VenteAbonnement) {
  const tous = await accesDeLAbonnement(abonnement, vente);
  if (!tous.length) {
    if (!vente.lab && (await echeancesSoldees(abonnement.id))) return { resultat: "solde" as const, fin: null };
    return { resultat: "sans_acces" as const };
  }

  // Échéances : la même date prévue sur tous les accès de l'abonnement (planifierEcheances les écrit ensemble).
  let prevue = tous.find((a) => a.echeancesFinPrevue)?.echeancesFinPrevue ?? null;
  const nbEcheances = prevue ? null : echeancesDeLAbonnement(abonnement);
  if (nbEcheances) prevue = await reparerEcheances(abonnement.id, nbEcheances);

  // Stripe ne garantit pas l'ordre : un événement plus ancien que le dernier appliqué ne doit rien écraser. `created`
  // est à la seconde : de la même seconde, une fin définitive (suppression, statut canceled ou incomplete_expired) passe
  // toujours, le reste non. Les rejeux d'un même événement sont reconnus par son identifiant (app/api/webhooks/stripe).
  const instant = evenementLe.getTime();
  const ancien = (a: (typeof tous)[number]) => {
    const dernier = a.stripeEvenementLe?.getTime();
    return dernier !== undefined && (instant < dernier || (instant === dernier && !finDefinitive(abonnement, supprime)));
  };
  const acces = tous.filter((a) => !ancien(a));
  if (!acces.length) return { resultat: "ancien" as const };
  const noms = new Map(
    (await prisma.tag.findMany({ where: { id: { in: acces.map((a) => a.tagId) } }, select: { id: true, nom: true } })).map((t) => [t.id, t.nom]),
  );
  const nomTag = (a: (typeof acces)[number]) => noms.get(a.tagId) ?? libelleVente(vente);

  // Une décision par accès (sa fin actuelle compte pour un impayé sans date de fin) ; les appels à Stripe, une fois.
  let refus: Awaited<ReturnType<typeof refusDuSolde>> = null;
  const decisions = acces.map((a) => {
    if (!prevue) return { acces: a, fin: finDAcces(abonnement, supprime, a.fin), solde: false, replanifier: false };
    return { acces: a, ...finDesEcheances(abonnement, supprime, prevue, a.fin) };
  });
  if (prevue && !nbEcheances && decisions.some((d) => d.replanifier)) await replanifierEcheances(abonnement.id, prevue);
  if (prevue && decisions.some((d) => d.solde)) refus = await refusDuSolde(abonnement.id);

  // Payé en entier : l'accès reste ouvert à vie et se détache de l'abonnement (activité « acces.solde »). Sinon, sa fin
  // suit l'abonnement ; arrêté à la date prévue sans la dernière échéance, l'activité dit pourquoi il se ferme au lieu
  // de rester ouvert (« acces.solde_refuse »).
  const soldes = decisions.filter((d) => d.solde && !refus);
  const changements = decisions
    .filter((d) => !(d.solde && !refus))
    .map((d) => ({ acces: d.acces, fin: d.fin, change: d.acces.fin?.getTime() !== d.fin?.getTime() }));
  const type = (fin: Date | null) => (refus ? "acces.solde_refuse" : fin ? "acces.fin_programmee" : "acces.prolonge");
  // Accès inactifs (fin passée) qui redeviennent actifs : « groupe d'accès donné » (lib/evenements-automatisations.ts)
  const maintenant = new Date();
  const rouverts = [
    ...soldes.map(({ acces: a }) => ({ acces: a, fin: null as Date | null })),
    ...changements.map(({ acces: a, fin }) => ({ acces: a, fin })),
  ].filter(({ acces: a, fin }) => !a.retireLe && a.fin !== null && a.fin <= maintenant && (fin === null || fin > maintenant));
  const evenements = await prisma.$transaction(async (tx) => {
    for (const { acces: a } of soldes) {
      // La marque de fin vue n'est effacée que pour un accès non retiré : sinon « accès terminé » se rejouerait à chaque
      // événement d'abonnement.
      await tx.acces.update({
        where: { id: a.id },
        data: { fin: null, abonnementStripeId: null, stripeEvenementLe: evenementLe, ...(a.retireLe ? {} : { finTraiteeLe: null }) },
      });
      await tx.activite.create({
        data: { userId: a.userId, type: "acces.solde", details: { tag: nomTag(a), abonnement: abonnement.id, echeancesFinPrevue: prevue!.toISOString() } },
      });
    }
    for (const { acces: a, fin, change } of changements) {
      // Rouvert ou prolongé (impayé réglé, résiliation annulée) : sa prochaine fin redéclenchera « accès terminé »
      // (lib/automatisations.ts).
      await tx.acces.update({
        where: { id: a.id },
        data: { fin, stripeEvenementLe: evenementLe, ...(!a.retireLe && (!fin || fin > new Date()) ? { finTraiteeLe: null } : {}) },
      });
      if (!change) continue;
      await tx.activite.create({
        data: {
          userId: a.userId,
          type: type(fin),
          details: {
            tag: nomTag(a),
            fin: fin?.toISOString() ?? null,
            abonnement: abonnement.id,
            statut: abonnement.status,
            ...(vente.lab ? {} : { offre: vente.nom }),
            ...(refus && prevue ? { ...refus, echeancesFinPrevue: prevue.toISOString() } : {}),
          },
        },
      });
    }
    return evenementsAccesDonne(
      tx,
      rouverts.map(({ acces: a }) => ({ accesId: a.id, userId: a.userId, tagId: a.tagId })),
      { origine: `abonnement ${abonnement.id}` },
    );
  });
  // Après la transaction ; un échec reste en attente et le tour le rejoue. Le bilan est noté au journal (le détail est sur
  // la fiche de l'élève).
  if (evenements.length) {
    const bilan = await appliquerEvenementsAcces(evenements);
    if (bilan.echecs || bilan.arretees)
      console.warn(`[lab] abonnement ${abonnement.id} rouvert : automatisations « groupe d'accès donné » en échec ou arrêtées`, bilan);
  }
  if (!changements.length) return { resultat: "solde" as const, fin: null };
  const change = changements.some((c) => c.change);
  if (refus && change) console.warn(`[lab] échéances : abonnement ${abonnement.id} arrêté sans la dernière échéance (${refus.raison}), accès fermés.`);
  return { resultat: change ? ("mis_a_jour" as const) : ("inchange" as const), fin: changements[0].fin, acces: changements.length };
}

// Paiement d'une offre traité alors que son abonnement est déjà terminé : l'événement de suppression, arrivé avant que
// les accès n'existent, a été classé sans rien fermer (app/api/webhooks/stripe). L'abonnement est relu chez Stripe et,
// s'il est terminé, ses règles de fin s'appliquent aux accès qui viennent de s'ouvrir. L'événement est daté de la fin
// réelle de l'abonnement : rejoué, il ne change plus rien (un impayé, sans date de fin, garde celle du premier passage).
// Rend null tant que l'abonnement court. Une erreur de lecture remonte (500, Stripe réessaie le paiement, idempotent),
// comme l'absence de clé : sans elle, rien ne dit que l'abonnement court encore.
export async function rattraperFinAbonnement(abonnementId: string, vente: VenteAbonnement) {
  const stripe = clientStripe();
  if (!stripe) throw new Error(`Abonnement ${abonnementId} : aucune clé Stripe pour vérifier qu'il court encore à l'ouverture de l'accès.`);
  const abonnement = await stripe.subscriptions.retrieve(abonnementId);
  if (!abonnementTermine(abonnement, false)) return null;
  return synchroniserAbonnement(abonnement, false, date(abonnement.ended_at) ?? new Date(), vente);
}
