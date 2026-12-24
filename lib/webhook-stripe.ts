import "server-only";
import { after, NextResponse } from "next/server";
import Stripe from "stripe";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { Prisma } from "@/generated/prisma/client";
import { appliquerEvenementsAcces } from "@/lib/acces";
import { traiterAchat } from "@/lib/automatisations";
import { cumulerBilans } from "@/lib/validations/automatisations";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettrePaiementEchoue } from "@/lib/declencheurs-automatisations";
import {
  abonnementTermine,
  estAbonnementLab,
  rattraperFinAbonnement,
  signalerEcheancesNonPlanifiees,
  synchroniserAbonnement,
  type VenteAbonnement,
} from "@/lib/lab";
import {
  adresseDuSite,
  alerterAdmin,
  lireSessionOffre,
  messageCourt,
  META_OFFRE,
  noterPaiementDiffere,
  offreDeLAbonnement,
  ouvrirAccesOffre,
  planifierEcheances,
  signalerSurreservation,
  synchroniserLiens,
} from "@/lib/offres";

// Abonnements du Lab et des offres vendues en abonnement ou en plusieurs fois (fin des accès), paiements des liens d'offre
// (ouverture d'un accès par tag de l'offre, lib/offres.ts), prélèvements refusés de ces abonnements (automatisations
// « paiement échoué »). Stripe relance (jusqu'à 3 jours) tant qu'il ne reçoit pas de 2xx : un événement n'est marqué
// traité qu'après succès. Un échec qui dure (événement émis depuis plus d'une heure) est signalé à l'équipe, une fois par
// événement.
// Traitement d'un événement Stripe déjà vérifié, pour l'organisme courant : appelé par /api/webhooks/stripe (organisme
// unique, secret STRIPE_WEBHOOK_SECRET) et par /api/webhooks/stripe-connect (compte relié d'un organisme du registre,
// contexte posé par avecOrganisme).
export async function traiterEvenementStripe(evenement: Stripe.Event) {
  switch (evenement.type) {
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return abonnement(evenement);
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return paiement(evenement);
    case "invoice.payment_failed":
      return paiementEchoue(evenement);
    default:
      return NextResponse.json({ ignore: true });
  }
}

const dejaTraite = async (id: string) => Boolean(await prisma.evenementStripe.findUnique({ where: { id }, select: { id: true } }));
const DEJA = () => NextResponse.json({ deja: true });

// Rend faux si l'événement est déjà marqué : deux livraisons croisées du même événement ont fait le même travail
// (idempotent), la seconde bute sur l'identifiant et répond « deja ».
async function marquerTraite(evenement: Stripe.Event) {
  try {
    await prisma.evenementStripe.create({ data: { id: evenement.id, type: evenement.type } });
    return true;
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return false;
    throw erreur;
  }
}

// ---------- Échec durable ----------

// Au bout d'une heure, Stripe a déjà réessayé plusieurs fois : l'échec a peu de chances de passer seul.
const ECHEC_DURABLE_MS = 3600_000;

type Echec = {
  // Paiement : la session ; abonnement : l'abonnement
  session?: string;
  abonnement?: string;
  // Offre payée, si on la connaît déjà ; « Le Lab » pour son abonnement
  offreId?: string | null;
  offre?: string | null;
  // Erreur levée, ou raison connue (aucun accès pour l'abonnement)
  erreur?: unknown;
  raison?: "acces_introuvable";
  // Les accès de la session sont déjà ouverts (l'échec vient de la suite)
  accesOuverts?: boolean;
};

// Réponse 500 (Stripe réessaiera) ; l'événement émis depuis plus d'une heure, l'équipe reçoit une alerte, une seule par
// événement (clé « webhook/<événement> », lib/offres.ts) : type, session ou abonnement, offre, erreur courte et ce qu'il
// faut faire. Une alerte qui échoue reste au journal sans changer la réponse.
async function echouer(evenement: Stripe.Event, echec: Echec, code = "erreur_interne") {
  if (Date.now() - evenement.created * 1000 >= ECHEC_DURABLE_MS) {
    await alerterEchecDurable(evenement, echec).catch((e: unknown) => console.error("[webhooks/stripe] alerte d'échec durable non envoyée", evenement.id, e));
  }
  return NextResponse.json({ erreur: code }, { status: 500 });
}

async function alerterEchecDurable(evenement: Stripe.Event, echec: Echec) {
  // L'offre peut venir de la métadonnée d'une session illisible : inconnue en base, elle n'est ni nommée ni liée.
  const enBase = echec.offreId ? await prisma.offre.findUnique({ where: { id: echec.offreId }, select: { id: true, nom: true } }) : null;
  const offre = echec.offre ?? enBase?.nom ?? null;
  const paiement = Boolean(echec.session);
  const prelevement = evenement.type === "invoice.payment_failed";
  const aFaire = prelevement
    ? "cherchez l’identifiant de l’événement dans le journal du serveur et corrigez la cause ; Stripe réessaie seul pendant 3 jours. Tant qu’il échoue, les automatisations « paiement échoué » de ces membres ne partent pas (les accès, eux, suivent l’abonnement)."
    : echec.raison
      ? "aucun accès n’est relié à cet abonnement. Pour le Lab, vérifiez que l’élève a un accès Lab actif avec la même adresse que chez Stripe (ou donnez-le, case « Abonnement payant au Lab » cochée) ; pour une offre, voyez si le paiement de l’élève a échoué lui aussi. Stripe réessaie seul pendant 3 jours."
      : paiement && !echec.accesOuverts
        ? "cherchez l’identifiant de l’événement dans le journal du serveur et corrigez la cause ; Stripe réessaie seul pendant 3 jours, ou renvoyez l’événement depuis Stripe (Développeurs, Webhooks). Si l’élève a payé et n’a toujours pas accès, ajoutez-le depuis la page de l’offre (Ajouter un participant)."
        : paiement
          ? "les accès sont ouverts, mais la suite (abonnement déjà terminé ?) n’a pas été vérifiée. Cherchez l’identifiant de l’événement dans le journal du serveur ; Stripe réessaie seul pendant 3 jours, sans rouvrir d’accès ni renvoyer d’e-mail."
          : "cherchez l’identifiant de l’événement dans le journal du serveur et corrigez la cause ; Stripe réessaie seul pendant 3 jours. Tant qu’il échoue, la fin des accès ne suit pas l’abonnement.";
  const test = !evenement.livemode;
  await alerterAdmin(
    `webhook/${evenement.id}`,
    emailAlerteAdmin({
      sujet: paiement ? "un paiement Stripe n’est pas traité" : prelevement ? "un prélèvement refusé n’est pas traité" : "un abonnement Stripe n’est pas suivi",
      resume: `Le webhook Stripe échoue depuis plus d’une heure sur un événement ${evenement.type}${offre ? ` (${offre})` : ""}.`,
      faits: [
        ["Événement", `${evenement.type}, ${evenement.id}`],
        ["Session Stripe", echec.session],
        ["Abonnement Stripe", echec.abonnement],
        ["Offre", offre],
        ["Erreur", echec.raison === "acces_introuvable" ? "aucun accès relié à l’abonnement" : echec.erreur === undefined ? null : messageCourt(echec.erreur)],
      ],
      aFaire,
      lien: enBase
        ? { libelle: "Ouvrir l’offre", url: adresseDuSite(`/admin/offres/${enBase.id}`) }
        : { libelle: "Ouvrir l’événement dans Stripe", url: `https://dashboard.stripe.com/${test ? "test/" : ""}events/${evenement.id}` },
    }),
  );
}

// ---------- Automatisations d'un achat ----------

// Après la réponse (`after`) : les automatisations « groupe d'accès donné » des accès que ce paiement vient d'ouvrir, puis
// celles de l'achat. Leurs événements sont durables : une coupure ici, et le tour de chaque minute les reprend.
export function automatisationsApresLaReponse(sessionId: string, userId: string, offre: string, evenements: string[]) {
  const lancer = () =>
    automatisationsDeLAchat(sessionId, userId, offre, evenements).catch((e: unknown) =>
      console.error("[webhooks/stripe] automatisations de l'achat non appliquées, le tour les reprendra", sessionId, e),
    );
  try {
    after(lancer);
  } catch (raison) {
    console.info(
      `[webhooks/stripe] after() indisponible (${raison instanceof Error ? raison.message : String(raison)}) : automatisations appliquées tout de suite`,
    );
    lancer();
  }
}

async function automatisationsDeLAchat(sessionId: string, userId: string, offre: string, evenements: string[]) {
  const bilan = cumulerBilans(await appliquerEvenementsAcces(evenements), await traiterAchat(sessionId));
  if (!bilan.echecs) return;
  // Le tour réessaie une erreur temporaire (5 essais en 24 h au plus) ; l'équipe est prévenue dès le premier échec, une fois
  // par session, puis une fois à l'abandon (lib/automatisations.ts).
  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }).catch(() => null);
  await alerterAdmin(
    `auto-achat:${sessionId}`,
    emailAlerteAdmin({
      sujet: "les automatisations d’un achat ont échoué",
      resume: `Les accès de l’achat ${offre ? `de ${offre} ` : ""}sont ouverts, mais ${bilan.echecs} automatisation${bilan.echecs > 1 ? "s ont" : " a"} échoué (tags de l’acheteur, groupes d’accès qu’ils donnent).`,
      faits: [
        ["Offre", offre],
        ["Élève", eleve ? `${eleve.name} (${eleve.email})` : userId],
        ["Session Stripe", sessionId],
      ],
      aFaire:
        "le serveur réessaie seul une erreur passagère (après 5 min, 30 min, 2 h puis 12 h ; 5 essais au plus) et vous prévient s’il abandonne. Ouvrez la fiche de l’élève : le fil d’activité dit quelle automatisation échoue et pourquoi ; posez le tag à la main si l’échec persiste.",
      lien: { libelle: "Ouvrir la fiche de l’élève", url: adresseDuSite(`/admin/eleves/${userId}`) },
    }),
  ).catch((e: unknown) => console.error("[webhooks/stripe] alerte d'automatisations non envoyée", sessionId, e));
}

// ---------- Abonnements ----------

async function abonnement(evenement: Stripe.CustomerSubscriptionUpdatedEvent | Stripe.CustomerSubscriptionDeletedEvent) {
  const abonnement = evenement.data.object;
  const echec: Echec = { abonnement: abonnement.id };
  try {
    // Le Lab (produit STRIPE_LAB_PRODUCT_ID), sinon une offre (son produit, ou la métadonnée du lien) ; tout autre
    // abonnement est ignoré.
    const offre = estAbonnementLab(abonnement) ? null : await offreDeLAbonnement(abonnement);
    const vente: VenteAbonnement | null = estAbonnementLab(abonnement) ? { lab: true } : offre ? { lab: false, offreId: offre.id, nom: offre.nom } : null;
    if (!vente) return NextResponse.json({ ignore: true });
    if (vente.lab) echec.offre = "Le Lab";
    else echec.offreId = vente.offreId;
    if (await dejaTraite(evenement.id)) return DEJA();
    const libelle = vente.lab ? "du Lab" : `de l'offre ${vente.nom}`;

    const resultat = await synchroniserAbonnement(abonnement, evenement.type === "customer.subscription.deleted", new Date(evenement.created * 1000), vente);
    if (resultat.resultat === "sans_acces") {
      // Abonnement terminé sans accès : rien à fermer (compte supprimé par l'élève après sa résiliation, lib/compte.ts).
      // Si le paiement d'une offre arrive ensuite (rejoué après un échec), il relit l'abonnement et ferme les accès qu'il
      // ouvre (rattraperFinAbonnement, plus bas).
      if (abonnementTermine(abonnement, evenement.type === "customer.subscription.deleted")) {
        if (!(await marquerTraite(evenement))) return DEJA();
        console.info(`[webhooks/stripe] abonnement ${libelle} terminé sans accès (compte supprimé ?)`, abonnement.id, evenement.id);
        return NextResponse.json({ ignore: true, raison: "acces_absent" });
      }
      // Accès pas encore créés ou importés (pour une offre, le paiement n'est pas encore arrivé), ou e-mail différent :
      // on laisse Stripe réessayer plutôt que de perdre l'événement.
      console.error(`[webhooks/stripe] aucun accès ${libelle} pour l'abonnement`, abonnement.id, evenement.id);
      return echouer(evenement, { ...echec, raison: "acces_introuvable" }, "acces_introuvable");
    }
    if (!(await marquerTraite(evenement))) return DEJA();
    return NextResponse.json(resultat);
  } catch (erreur) {
    console.error("[webhooks/stripe]", evenement.id, erreur);
    return echouer(evenement, { ...echec, erreur });
  }
}

// ---------- Prélèvement refusé ----------

// Facture d'un abonnement impayée : renouvellement du Lab ou d'une formule mensuelle ou annuelle d'une offre, fin d'un
// essai, échéance d'un paiement en plusieurs fois. Les membres et leurs groupes ou leur offre se retrouvent comme pour
// les autres événements d'abonnement, par les accès reliés à l'abonnement (Acces.abonnementStripeId) : un événement
// « paiement échoué » par membre (lib/declencheurs-automatisations.ts), une seule fois par facture même si Stripe signale
// chaque nouvel essai de prélèvement (clé d'unicité). Rien ne change aux accès : leur fin suit l'abonnement
// (customer.subscription.updated, impayé définitif). Ignoré : facture sans abonnement (paiement unique), ou abonnement
// relié à aucun accès (vente du site, première facture d'un paiement différé jamais encaissé, accès pas encore relié :
// rien à déclencher). L'événement est marqué traité dans la même transaction que l'écriture, en mode strict : si elle
// échoue, rien n'est marqué, la réponse 500 fait réessayer Stripe.
async function paiementEchoue(evenement: Stripe.InvoicePaymentFailedEvent) {
  const facture = evenement.data.object;
  const lie = facture.parent?.subscription_details?.subscription;
  const abonnementId = typeof lie === "string" ? lie : lie?.id;
  const factureId = facture.id;
  // Sans `parent` (endpoint en version d'API antérieure au 2025-03-31, où l'abonnement se lisait sur `facture.subscription`),
  // l'abonnement est introuvable : l'événement est ignoré, et le journal dit pourquoi (passer l'endpoint à une version récente).
  if (!facture.parent) {
    console.warn(
      `[webhooks/stripe] ${evenement.id} : facture ${factureId ?? "?"} sans « parent », abonnement introuvable (endpoint en version d'API antérieure au 2025-03-31 ?) ; « paiement échoué » non émis.`,
    );
  }
  if (!abonnementId || !factureId) return NextResponse.json({ ignore: true });
  try {
    if (!(await prisma.acces.count({ where: { abonnementStripeId: abonnementId } }))) return NextResponse.json({ ignore: true, raison: "sans_acces" });
    if (await dejaTraite(evenement.id)) return DEJA();
    let evenements: string[];
    try {
      evenements = await prisma.$transaction(async (tx) => {
        await tx.evenementStripe.create({ data: { id: evenement.id, type: evenement.type } });
        return emettrePaiementEchoue(
          tx,
          { abonnementStripeId: abonnementId, factureId, montantCentimes: facture.amount_due, tentative: facture.attempt_count },
          { strict: true },
        );
      });
    } catch (erreur) {
      // Deux livraisons croisées du même événement : la seconde bute sur son identifiant.
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return DEJA();
      throw erreur;
    }
    appliquerApresLaReponse(evenements, "webhooks/stripe");
    return NextResponse.json({ paiementEchoue: evenements.length });
  } catch (erreur) {
    console.error("[webhooks/stripe]", evenement.id, erreur);
    return echouer(evenement, { abonnement: abonnementId, erreur });
  }
}

// ---------- Paiements ----------

// Paiement d'un lien d'offre, collé sur le site ou ouvert depuis la vitrine du LMS par un élève connecté (les accès vont
// alors à son compte, lib/offres.ts). La formule payée se retrouve par son lien (session.payment_link), sinon par la
// métadonnée de l'offre. Un moyen de paiement différé (prélèvement SEPA) termine la session avant l'encaissement : les
// accès s'ouvrent alors à checkout.session.async_payment_succeeded (l'élève connecté qui attend en est informé sur la
// page de bienvenue, activité « achat.paiement_differe »). Les deux événements visent la même session, l'ouverture est
// idempotente sur sa référence : le second ne crée rien de plus.
// Un accès par tag de l'offre, un seul e-mail. Au-delà des places (paiement commencé avant que la dernière ne soit
// prise), l'élève garde son accès et l'équipe est prévenue. En abonnement, une fois les accès ouverts, l'abonnement est
// relu : déjà terminé (sa suppression, arrivée avant les accès, a été classée sans rien fermer), il les ferme selon ses
// règles de fin (lib/lab.ts) ; sinon, en plusieurs fois, il reçoit sa date d'arrêt (lib/offres.ts), notée sur tous ses
// accès. Si Stripe refuse, la réponse 500 fait réessayer l'événement : les accès, déjà ouverts, ne sont pas recréés,
// l'e-mail ne repart pas et la fin, datée de l'arrêt de l'abonnement, ne change plus ; une date d'arrêt toujours pas
// posée au bout d'une heure est signalée (fiche élève, alerte « posez la date d'arrêt dans Stripe »). Enfin les liens
// de l'offre suivent les places restantes (lib/ventes.ts).
async function paiement(evenement: Stripe.CheckoutSessionCompletedEvent | Stripe.CheckoutSessionAsyncPaymentSucceededEvent) {
  // L'offre de la métadonnée, pour l'alerte d'une session que lireSessionOffre refuserait (vérifiée en base à l'alerte).
  const meta = evenement.data.object.metadata?.[META_OFFRE];
  const echec: Echec = { session: evenement.data.object.id, offreId: typeof meta === "string" ? meta.slice(0, 40) : null };
  // Paiement en plusieurs fois dont la date d'arrêt est en cours de pose (pour l'alerte d'un échec qui dure).
  let echeances: { abonnement: string; nb: number } | null = null;
  try {
    const session = await lireSessionOffre(evenement.data.object);
    if (!session) return NextResponse.json({ ignore: true });
    echec.offreId = session.offreId;
    if (session.payment_status === "unpaid") {
      await noterPaiementDiffere(session);
      return NextResponse.json({ attente: "paiement_differe" });
    }
    if (await dejaTraite(evenement.id)) return DEJA();

    const resultat = await ouvrirAccesOffre(session);
    echec.offre = resultat.offre;
    echec.accesOuverts = true;
    // Une place de trop : l'élève garde son accès, l'équipe décide. Un échec ici reste au journal (l'achat, rejoué, ne
    // repasserait plus par ici).
    if (resultat.statut === "cree") {
      await signalerSurreservation(session, resultat.userId, resultat.offre).catch((e: unknown) =>
        console.error("[webhooks/stripe] surréservation non vérifiée", session.id, e),
      );
    }
    // Automatisations de l'achat (lib/automatisations.ts) : tags posés sur l'acheteur, qui peuvent donner d'autres groupes
    // d'accès. Leurs événements sont écrits avec les accès (même transaction) et appliqués après la réponse, même quand le
    // paiement est rejoué (« deja », après un échec plus loin, sans consommer d'essai), sinon par le tour de chaque
    // minute. Elles ne lèvent pas ; un échec est noté sur la fiche élève, rejoué, et signalé une fois à l'équipe.
    automatisationsApresLaReponse(session.id, resultat.userId, resultat.offre, resultat.evenements);
    const vente: VenteAbonnement = { lab: false, offreId: session.offreId, nom: resultat.offre };
    const termine = session.subscription ? await rattraperFinAbonnement(session.subscription, vente) : null;
    const aPlanifier = session.nbEcheances && session.subscription && !termine ? { abonnement: session.subscription, nb: session.nbEcheances } : null;
    echeances = aPlanifier;
    const plan = aPlanifier ? await planifierEcheances(aPlanifier.abonnement, aPlanifier.nb) : null;
    // Date d'arrêt posée : un échec plus loin n'est pas le sien.
    echeances = null;
    // Une place de moins : la dernière prise éteint les liens de l'offre. Les accès sont ouverts et l'élève prévenu : un
    // refus de Stripe ici reste au journal sans faire rejouer le paiement ; le tour des inscriptions réaligne.
    await synchroniserLiens(session.offreId).catch((e: unknown) => console.error("[webhooks/stripe] liens non alignés sur les inscriptions", session.id, e));
    if (!(await marquerTraite(evenement))) return DEJA();
    return NextResponse.json({
      ...resultat,
      ...(plan ? { echeancesFinPrevue: plan.fin.toISOString() } : {}),
      ...(termine ? { abonnementTermine: termine } : {}),
    });
  } catch (erreur) {
    console.error("[webhooks/stripe]", evenement.id, erreur);
    // Date d'arrêt des échéances toujours pas posée au bout d'une heure : l'alerte dit de la poser dans Stripe (fiche
    // élève comprise), à la place de l'alerte générale.
    if (echeances && Date.now() - evenement.created * 1000 >= ECHEC_DURABLE_MS) {
      await signalerEcheancesNonPlanifiees(echeances.abonnement, messageCourt(erreur), { nbEcheances: echeances.nb });
      return NextResponse.json({ erreur: "erreur_interne" }, { status: 500 });
    }
    return echouer(evenement, { ...echec, erreur });
  }
}
