import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { Prisma } from "@/generated/prisma/client";
import { ouvrirAccesParOffre } from "@/lib/acces";
import { declarerPaiementDataFast } from "@/lib/datafast";
import { prisma } from "@/lib/db";
import { ErreurEnvoi } from "@/lib/email";
import { adresseDuSite, alerterAdmin, messageCourt, nomDeLAcheteur, signalerSurreservation, synchroniserLiens } from "@/lib/offres";
import { adresseEleves } from "@/lib/validations/eleves";
import { formaterPrix } from "@/lib/validations/offres";
import { automatisationsApresLaReponse } from "@/lib/webhook-stripe";

// Événements Creem (app/api/webhooks/creem), signature déjà vérifiée. Creem relivre tant qu'il ne reçoit pas de 2xx :
// un événement n'est marqué traité (EvenementCreem) qu'après succès, et une erreur répond 500.
// - checkout.completed : paiement d'une formule vendue par Creem. Un accès par groupe de l'offre (lib/acces.ts,
//   ouvrirAccesParOffre : élève créé s'il n'existe pas, origine ACHAT, référence = la session ch_…, idempotent, un seul
//   e-mail), sur le compte de l'élève connecté qui a acheté depuis la vitrine (métadonnée lms_user_id), sinon par
//   l'adresse saisie chez Creem ; reliés à l'abonnement Creem s'il y en a un. Puis les automatisations de l'achat, la
//   surréservation et les liens de l'offre, comme pour Stripe.
// - subscription.* : la fin des accès reliés à l'abonnement (Acces.abonnementCreemId) suit son état : résiliation
//   programmée, fin à la date de fin de période ; annulé, impayé ou en pause, fermé à la date de l'événement ; de
//   nouveau actif ou payé, rouvert. Un accès retiré à la main ne rouvre jamais. Les événements arrivent dans le désordre
//   possible : la date du dernier appliqué est gardée par accès (Acces.stripeEvenementLe, colonne partagée avec Stripe),
//   un plus ancien est ignoré.
// - refund.created, dispute.created : l'équipe est prévenue (rien n'est retiré tout seul, comme pour Stripe).
// Ce qui échoue ne reste pas dans le journal : l'équipe reçoit une alerte par e-mail (en mode réel) quand un événement ne
// passe pas (alerterEchec), et quand un paiement porte sur un produit que le LMS ne connaît pas (alerterProduitInconnu).

const evenementSchema = z.object({
  id: z.string().min(1).max(100),
  eventType: z.string(),
  created_at: z.number(),
  object: z.unknown(),
});
export type EvenementCreem = z.infer<typeof evenementSchema>;

export function lireEvenementCreem(corps: string): EvenementCreem | null {
  try {
    const lu = evenementSchema.safeParse(JSON.parse(corps));
    return lu.success ? lu.data : null;
  } catch {
    return null;
  }
}

const id = (prefixe: string) => z.string().startsWith(prefixe).max(100);
const metadataSchema = z
  .record(z.string(), z.unknown())
  .nullish()
  .transform((m) => m ?? {});
const chaine = (valeur: unknown) => (typeof valeur === "string" && valeur.length > 0 && valeur.length <= 100 ? valeur : null);

const checkoutSchema = z.object({
  id: id("ch_"),
  product: z.union([id("prod_"), z.object({ id: id("prod_") })]).transform((p) => (typeof p === "string" ? p : p.id)),
  customer: z.object({ email: z.string().trim().toLowerCase().pipe(z.email()), name: z.string().nullish() }).nullish(),
  subscription: z
    .union([id("sub_"), z.object({ id: id("sub_") })])
    .nullish()
    .transform((s) => (s ? (typeof s === "string" ? s : s.id) : null)),
  order: z.object({ status: z.string(), amount_paid: z.number().nullish(), amount: z.number().nullish(), currency: z.string().nullish() }).nullish(),
  metadata: metadataSchema,
});

const abonnementSchema = z.object({
  id: id("sub_"),
  status: z.string(),
  current_period_end_date: z.string().nullish(),
});

const DEJA = () => NextResponse.json({ deja: true });

async function marquerTraite(evenement: EvenementCreem) {
  try {
    await prisma.evenementCreem.create({ data: { id: evenement.id, type: evenement.eventType } });
    return true;
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return false;
    throw erreur;
  }
}
const dejaTraite = async (evenementId: string) => Boolean(await prisma.evenementCreem.findUnique({ where: { id: evenementId }, select: { id: true } }));

// `test` : événement signé par le secret du webhook du mode test (CREEM_WEBHOOK_SECRET_TEST). Un paiement n'ouvre des
// accès que si la formule payée est dans le même mode que l'événement : offre de test pour un événement de test, offre
// réelle pour un événement réel.
export async function traiterEvenementCreem(evenement: EvenementCreem, test = false) {
  try {
    if (await dejaTraite(evenement.id)) return DEJA();
    switch (evenement.eventType) {
      case "checkout.completed":
        return await paiement(evenement, test);
      case "subscription.active":
      case "subscription.paid":
      case "subscription.trialing":
      case "subscription.update":
      case "subscription.scheduled_cancel":
      case "subscription.canceled":
      case "subscription.unpaid":
      case "subscription.paused":
        return await abonnement(evenement);
      case "refund.created":
      case "dispute.created":
        return await remboursement(evenement);
      default:
        return NextResponse.json({ ignore: true });
    }
  } catch (erreur) {
    console.error("[webhooks/creem]", evenement.id, evenement.eventType, erreur);
    if (!test) await alerterEchec(evenement, erreur).catch((e: unknown) => console.error("[webhooks/creem] alerte d'échec non envoyée", evenement.id, e));
    return NextResponse.json({ erreur: "erreur_interne" }, { status: 500 });
  }
}

// ---------- Alertes ----------

// Creem relivre un événement 30 s, 5 min, 30 min puis 6 h après le premier essai, et abandonne
// (docs.creem.io/code/webhooks). Le dernier essai arrive donc plus de 6 h après l'événement.
const DERNIER_ESSAI_MS = 6 * 3_600_000;
// Un événement d'abonnement peut devancer son paiement de quelques secondes : l'essai suivant le trouve relié.
const ATTENTE_PAIEMENT_MS = 2 * 60_000;
class PaiementAttendu extends Error {}

// Ce que l'on sait de l'acheteur et de son paiement, lu sans rien exiger : l'événement peut être celui que le schéma refuse.
const texteOuRien = (valeur: unknown) => (typeof valeur === "string" && valeur.trim() ? valeur.trim().slice(0, 200) : null);
const objetOuVide = (valeur: unknown) => (valeur && typeof valeur === "object" ? (valeur as Record<string, unknown>) : {});
function faitsDuPaiement(evenement: EvenementCreem) {
  const objet = objetOuVide(evenement.object);
  const [client, produit, commande] = [objetOuVide(objet.customer), objetOuVide(objet.product), objetOuVide(objet.order)];
  const email = texteOuRien(client.email)?.toLowerCase() ?? null;
  const nom = texteOuRien(client.name);
  const centimes = [commande.amount_paid, commande.amount].find((m): m is number => typeof m === "number") ?? null;
  const devise = texteOuRien(commande.currency)?.toUpperCase() ?? "EUR";
  const produitId = texteOuRien(produit.id) ?? texteOuRien(objet.product);
  const produitNom = texteOuRien(produit.name);
  return {
    email,
    reference: texteOuRien(objet.id),
    acheteur: email && nom ? `${nom} (${email})` : (email ?? nom),
    produit: produitNom && produitId ? `${produitNom} (${produitId})` : (produitNom ?? produitId),
    montant: centimes === null ? null : devise === "EUR" ? formaterPrix(centimes) : `${(centimes / 100).toLocaleString("fr-FR")} ${devise}`,
  };
}

// Un événement qui échoue : alerte dès le premier essai (un acheteur attend), une fois par paiement, puis une dernière
// quand Creem n'essaiera plus. Rien si l'erreur est celle de l'envoi d'une alerte : le prochain essai la retentera.
async function alerterEchec(evenement: EvenementCreem, erreur: unknown) {
  if (erreur instanceof ErreurEnvoi) return;
  const age = Date.now() - evenement.created_at;
  if (erreur instanceof PaiementAttendu && age < ATTENTE_PAIEMENT_MS) return;
  const { email, reference, acheteur, produit, montant } = faitsDuPaiement(evenement);
  const achat = evenement.eventType === "checkout.completed";
  const abonnement = evenement.eventType.startsWith("subscription.");
  const dernier = age >= DERNIER_ESSAI_MS;
  const suite = dernier
    ? "Creem n’essaiera plus. Une fois la cause corrigée, renvoyez l’événement depuis Creem (rubrique Developers)"
    : "Creem réessaie seul 30 secondes, 5 minutes, 30 minutes puis 6 heures après le paiement, et abandonne ensuite";
  await alerterAdmin(
    `creem-echec/${(achat && reference) || evenement.id}${dernier ? "/dernier" : ""}`,
    emailAlerteAdmin({
      sujet: achat
        ? "un paiement Creem n’est pas enregistré"
        : abonnement
          ? "un abonnement Creem n’est pas suivi"
          : "un remboursement ou un litige Creem n’est pas traité",
      resume: achat
        ? `Un achat payé chez Creem n’a pas pu être enregistré${dernier ? " après tous les essais" : ""} : l’acheteur n’a peut-être pas accès à sa formation.`
        : `La plateforme n’a pas pu traiter un événement Creem (${evenement.eventType})${dernier ? " après tous les essais" : ""}.`,
      faits: [
        ["Acheteur", acheteur],
        ["Produit", produit],
        ["Montant", montant],
        [abonnement ? "Abonnement Creem" : "Paiement Creem", reference],
        ["Événement", `${evenement.eventType}, ${evenement.id}`],
        ["Erreur", messageCourt(erreur)],
      ],
      aFaire: achat
        ? `cherchez l’acheteur parmi les élèves. S’il a son accès, un nouvel essai a réussi : rien à faire. Sinon, ajoutez-le depuis la page de l’offre (Ajouter un participant). ${suite}.`
        : abonnement
          ? `vérifiez dans Creem l’état de l’abonnement et réglez la fin de l’accès depuis la fiche de l’élève. ${suite}.`
          : `vérifiez le paiement dans Creem, puis retirez l’accès depuis la fiche de l’élève si nécessaire. ${suite}.`,
      lien: { libelle: email ? "Chercher l’acheteur" : "Ouvrir les élèves", url: adresseDuSite(adresseEleves({ q: email ?? "" })) },
    }),
  );
}

// Paiement réel qui n'ouvre rien : produit relié à aucune formule du LMS (boutique ou produit recréé chez Creem), ou offre
// restée en mode test. Une alerte par paiement ; refusée, elle lève, et Creem relivre.
async function alerterProduitInconnu(evenement: EvenementCreem, checkoutId: string, offreDeTest: boolean) {
  const { acheteur, produit, montant } = faitsDuPaiement(evenement);
  await alerterAdmin(
    `creem-inconnu/${checkoutId}`,
    emailAlerteAdmin({
      sujet: offreDeTest ? "un paiement réel porte sur une offre de test" : "un paiement Creem porte sur un produit inconnu",
      resume: `Un achat payé chez Creem n’a ouvert aucun accès : ${offreDeTest ? "l’offre de ce produit est en mode test" : "ce produit n’est relié à aucune offre de la plateforme"}.`,
      faits: [
        ["Acheteur", acheteur],
        ["Produit", produit],
        ["Montant", montant],
        ["Paiement Creem", checkoutId],
      ],
      aFaire:
        "si ce produit donne accès à une formation, ajoutez l’acheteur depuis la page de l’offre (Ajouter un participant), puis vérifiez que le lien d’achat du site mène bien au produit de cette offre : les prochains acheteurs seraient dans le même cas.",
      lien: { libelle: "Ouvrir les offres", url: adresseDuSite("/admin/offres") },
    }),
  );
}

// ---------- Paiement ----------

async function paiement(evenement: EvenementCreem, test: boolean) {
  const lu = checkoutSchema.safeParse(evenement.object);
  if (!lu.success) throw new Error(`Paiement Creem illisible : ${lu.error.message}`);
  const checkout = lu.data;
  // La formule par son produit, sinon par la métadonnée de la session ; un autre produit Creem n'est pas une vente du LMS.
  const champs = { offreId: true, mode: true, offre: { select: { creemTest: true } } } as const;
  const formule =
    (await prisma.formule.findUnique({ where: { creemProduitId: checkout.product }, select: champs })) ??
    (chaine(checkout.metadata.lms_formule_id)
      ? await prisma.formule.findUnique({ where: { id: chaine(checkout.metadata.lms_formule_id)! }, select: champs })
      : null);
  const paye = !checkout.order || checkout.order.status === "paid";
  if (!formule) {
    if (!test && paye) await alerterProduitInconnu(evenement, checkout.id, false);
    return NextResponse.json({ ignore: true, raison: "produit_hors_lms" });
  }
  // Paiement de test sur une offre réelle (ou l'inverse) : rien ne s'ouvre.
  if (formule.offre.creemTest !== test) {
    console.error(
      `[webhooks/creem] paiement ${checkout.id} en mode ${test ? "test" : "réel"} sur une offre ${formule.offre.creemTest ? "de test" : "réelle"} : ignoré`,
    );
    if (!test && paye) await alerterProduitInconnu(evenement, checkout.id, true);
    if (!(await marquerTraite(evenement))) return DEJA();
    return NextResponse.json({ ignore: true, raison: "mode_different" });
  }
  if (!paye) return NextResponse.json({ attente: checkout.order?.status });

  const userId = chaine(checkout.metadata.lms_user_id);
  const compte = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } }) : null;
  const email = compte?.email ?? checkout.customer?.email;
  if (!email) throw new Error(`Paiement Creem ${checkout.id} sans adresse.`);

  const resultat = await ouvrirAccesParOffre({
    email,
    nom: compte ? compte.name.trim().slice(0, 120) || undefined : nomDeLAcheteur(checkout.customer?.name),
    offreId: formule.offreId,
    origine: "ACHAT",
    reference: checkout.id,
    abonnementCreemId: checkout.subscription ?? undefined,
    // Abonnement mensuel ou annuel : il règle la durée des accès
    sansDurees: formule.mode === "MENSUEL" || formule.mode === "ANNUEL",
    envoyerEmail: true,
    automatisationsApres: true,
  });
  if (resultat.statut === "cree") {
    await signalerSurreservation({ id: checkout.id, offreId: formule.offreId }, resultat.userId, resultat.offre).catch((e: unknown) =>
      console.error("[webhooks/creem] surréservation non vérifiée", checkout.id, e),
    );
  }
  automatisationsApresLaReponse(checkout.id, resultat.userId, resultat.offre, resultat.evenements);
  // Revenus dans DataFast, pour une vente partie d’un site de vente (métadonnées posées par son lien vers Creem) ; DataFast
  // dédoublonne sur la session, un paiement rejoué ne compte pas deux fois.
  if (checkout.order)
    declarerPaiementDataFast({
      site: chaine(checkout.metadata.datafast_site),
      visiteur: chaine(checkout.metadata.datafast_visitor_id),
      montantCentimes: checkout.order.amount_paid ?? checkout.order.amount ?? 0,
      devise: checkout.order.currency ?? "EUR",
      transaction: checkout.id,
      email,
    });
  await synchroniserLiens(formule.offreId).catch((e: unknown) => console.error("[webhooks/creem] liens non alignés sur les inscriptions", checkout.id, e));
  if (!(await marquerTraite(evenement))) return DEJA();
  return NextResponse.json({ statut: resultat.statut, offre: resultat.offre, emailEnvoye: resultat.emailEnvoye });
}

// ---------- Abonnements ----------

type Effet = { fin: Date | null } | null;

function effetDe(evenement: EvenementCreem, abonnement: z.infer<typeof abonnementSchema>): Effet {
  const le = new Date(evenement.created_at);
  const finPeriode = abonnement.current_period_end_date ? new Date(abonnement.current_period_end_date) : null;
  switch (evenement.eventType) {
    case "subscription.scheduled_cancel":
      return { fin: finPeriode && !Number.isNaN(finPeriode.getTime()) ? finPeriode : le };
    case "subscription.canceled":
    case "subscription.unpaid":
    case "subscription.paused":
      return { fin: le };
    case "subscription.active":
    case "subscription.paid":
    case "subscription.trialing":
      return { fin: null };
    case "subscription.update":
      // Un changement sans changement d'état (produit, quantité) ne touche pas aux accès.
      return abonnement.status === "active" || abonnement.status === "trialing" ? { fin: null } : null;
    default:
      return null;
  }
}

async function abonnement(evenement: EvenementCreem) {
  const lu = abonnementSchema.safeParse(evenement.object);
  if (!lu.success) throw new Error(`Abonnement Creem illisible : ${lu.error.message}`);
  const effet = effetDe(evenement, lu.data);
  const le = new Date(evenement.created_at);
  const acces = await prisma.acces.findMany({
    where: { abonnementCreemId: lu.data.id, retireLe: null },
    select: { id: true, userId: true, fin: true, stripeEvenementLe: true, tag: { select: { nom: true } } },
  });
  // Abonnement sans accès : vente hors LMS, ou paiement pas encore traité (Creem relivre ; le paiement relie l'abonnement).
  if (!acces.length) {
    if (evenement.eventType === "subscription.active" || evenement.eventType === "subscription.paid" || evenement.eventType === "subscription.trialing") {
      return NextResponse.json({ ignore: true, raison: "sans_acces" });
    }
    const formuleDuProduit = await produitDuLms(evenement.object);
    if (formuleDuProduit) throw new PaiementAttendu(`Abonnement Creem ${lu.data.id} (${evenement.eventType}) sans accès relié : paiement pas encore traité ?`);
    return NextResponse.json({ ignore: true, raison: "hors_lms" });
  }
  if (!effet) {
    if (!(await marquerTraite(evenement))) return DEJA();
    return NextResponse.json({ ignore: true, raison: "sans_effet" });
  }
  let changes = 0;
  await prisma.$transaction(async (tx) => {
    for (const a of acces) {
      if (a.stripeEvenementLe && a.stripeEvenementLe > le) continue;
      const memeFin = (a.fin?.getTime() ?? null) === (effet.fin?.getTime() ?? null);
      await tx.acces.update({
        where: { id: a.id },
        data: { stripeEvenementLe: le, ...(memeFin ? {} : { fin: effet.fin, ...(!effet.fin || effet.fin > new Date() ? { finTraiteeLe: null } : {}) }) },
      });
      if (memeFin) continue;
      changes++;
      await tx.activite.create({
        data: {
          userId: a.userId,
          type: effet.fin ? "acces.fin_programmee" : "acces.prolonge",
          details: { tag: a.tag.nom, fin: effet.fin?.toISOString() ?? null, abonnement: lu.data.id, statut: lu.data.status, prestataire: "creem" },
        },
      });
    }
  });
  if (!(await marquerTraite(evenement))) return DEJA();
  return NextResponse.json({ abonnement: lu.data.id, acces: acces.length, changes });
}

// L'objet d'un événement d'abonnement nomme-t-il un produit vendu par le LMS ?
async function produitDuLms(objet: unknown) {
  const produit = (objet as { product?: unknown } | null)?.product;
  const produitId = typeof produit === "string" ? produit : chaine((produit as { id?: unknown } | null)?.id);
  if (!produitId) return null;
  return prisma.formule.findUnique({ where: { creemProduitId: produitId }, select: { id: true } });
}

// ---------- Remboursements et litiges ----------

async function remboursement(evenement: EvenementCreem) {
  const objet = (evenement.object ?? {}) as Record<string, unknown>;
  const checkout = chaine((objet.checkout as { id?: unknown } | null)?.id) ?? chaine(objet.checkout);
  const acces = checkout
    ? await prisma.acces.findFirst({ where: { reference: checkout }, select: { offreId: true, user: { select: { id: true, name: true, email: true } } } })
    : null;
  if (!acces) {
    if (!(await marquerTraite(evenement))) return DEJA();
    return NextResponse.json({ ignore: true, raison: "hors_lms" });
  }
  const litige = evenement.eventType === "dispute.created";
  // Alerte refusée : elle lève, l'événement n'est pas marqué traité et Creem relivre.
  await alerterAdmin(
    `creem/${evenement.id}`,
    emailAlerteAdmin({
      sujet: litige ? "un paiement Creem est contesté" : "un paiement Creem a été remboursé",
      resume: `${litige ? "Un litige a été ouvert" : "Un remboursement a été fait"} chez Creem sur un achat d’offre. Les accès de l’élève restent ouverts.`,
      faits: [
        ["Élève", `${acces.user.name} (${acces.user.email})`],
        ["Paiement Creem", checkout],
        ["Événement", evenement.id],
      ],
      aFaire: "retirez l’accès depuis la fiche de l’élève si le remboursement ou le litige le justifie.",
      lien: { libelle: "Ouvrir la fiche", url: adresseDuSite(`/admin/eleves/${acces.user.id}`) },
    }),
  );
  if (!(await marquerTraite(evenement))) return DEJA();
  return NextResponse.json({ alerte: true });
}
