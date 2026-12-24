import "server-only";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { z } from "zod";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { Prisma } from "@/generated/prisma/client";
import { ouvrirAccesParOffre } from "@/lib/acces";
import { prisma } from "@/lib/db";
import { envoyerEmail } from "@/lib/email";
import { lireReglages, lireReglagesEnBase, reglagesParDefaut } from "@/lib/reglages";
import { clientStripe } from "@/lib/stripe";
import {
  creemActif,
  creemIndisponible,
  ecrireProduitFormule,
  retourApresPaiementCreem,
  ErreurCreem,
  lireProduit,
  reglerStatutProduit,
  renommerProduitFormule,
} from "@/lib/creem";
import { FINE, guillemets } from "@/lib/typographie";
import { type EtatVentes, lireEtatDesVentes } from "@/lib/ventes";
import {
  avecEssai,
  ECHEANCES_MAX,
  ECHEANCES_MIN,
  formaterPrix,
  type FormuleInput,
  formuleDe,
  libelleEcheances,
  montantEcheance,
} from "@/lib/validations/offres";
import { urlApp } from "@/lib/organisme/contexte";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Vente des offres depuis l'admin : une offre (ce que l'élève achète, modèle Offre) a un produit Stripe à son nom, et
// autant de formules que de façons de payer (paiement unique, abonnement, paiement en plusieurs fois), chacune avec son
// prix et son lien de paiement (Payment Link). L'administrateur colle le lien qu'il veut sur sa page de vente ; l'élève connecté
// choisit le sien sur la vitrine du LMS. Le paiement revient par le webhook (app/api/webhooks/stripe), qui ouvre un accès
// par tag de l'offre et suit l'abonnement jusqu'à sa fin (lib/lab.ts). Le Lab garde son abonnement d'avant (produit
// STRIPE_LAB_PRODUCT_ID) : aucune offre ne le donne.

// Métadonnée posée sur le produit, chaque prix, chaque lien et chaque abonnement (subscription_data) : Stripe la recopie
// sur chaque session de paiement créée par le lien. Elle désigne l'offre, quelle que soit la formule payée.
export const META_OFFRE = "lms_offre_id";
// Liens créés avant les offres, quand un tag se vendait seul : lue par le webhook seulement, pour ces liens-là.
export const META_TAG = "lms_tag_id";
// Paiement en plusieurs fois : nombre d'échéances, posé de même sur le lien et sur l'abonnement. L'achat se décrit ainsi
// lui-même : une formule ajoutée ou retirée après coup ne change rien aux échéances d'un élève.
export const META_ECHEANCES = "lms_echeances";

// Page d'arrivée après paiement : surveiller sa boîte mail, ou entrer tout de suite pour l'élève déjà connecté
// (publique, sous /connexion).
export const PAGE_APRES_PAIEMENT = "/connexion/bienvenue";

// Retour des liens créés : Stripe remplace {CHECKOUT_SESSION_ID} par la session payée, que la page de bienvenue lit
// (paramètre `session`). Les accolades restent littérales : new URL() les encoderait (%7B…%7D) et Stripe ne
// reconnaîtrait plus la variable. Un lien d'avant ce paramètre, réactivé, garde son retour sans session.
function retourApresPaiement() {
  return `${new URL(PAGE_APRES_PAIEMENT, urlApp()).toString()}?session={CHECKOUT_SESSION_ID}`;
}

// Refus à montrer tel quel sur la page de l'offre.
export class ErreurVente extends Error {}

const SANS_CLE = `Vente indisponible${FINE}: aucune clé de paiement n’est configurée sur ce serveur (CREEM_API_KEY ou STRIPE_SECRET_KEY).`;
const SANS_CLE_CREEM = `Vente indisponible${FINE}: aucune clé Creem n’est configurée sur ce serveur (CREEM_API_KEY).`;
const SANS_CLE_CREEM_TEST = `Vente de test indisponible${FINE}: aucune clé du mode test de Creem n’est configurée sur ce serveur (CREEM_API_KEY_TEST).`;
// Offre de test : la clé du mode test ; sinon, celle du mode réel (lib/creem.ts).
function exigerCreem(test: boolean) {
  if (!creemActif(test)) throw new ErreurVente(test ? SANS_CLE_CREEM_TEST : SANS_CLE_CREEM);
}

// Avant d'éteindre les liens d'une offre : chaque prestataire qui en vend une formule doit être joignable.
async function exigerPrestataires(offreId: string) {
  const formules = await prisma.formule.findMany({
    where: { offreId },
    select: { fournisseur: true, offre: { select: { creemTest: true } } },
    distinct: ["fournisseur"],
  });
  if (formules.some((f) => f.fournisseur === "STRIPE")) client();
  const creem = formules.find((f) => f.fournisseur === "CREEM");
  if (creem) exigerCreem(creem.offre.creemTest);
}

function client() {
  const stripe = clientStripe();
  if (!stripe) throw new ErreurVente(SANS_CLE);
  return stripe;
}

// Erreur de Stripe dite à l'administrateur ; le détail technique (clé masquée, permission manquante) reste dans le journal, avec
// `contexte` (l'offre ou la formule en cause) et l'identifiant de la requête chez Stripe (à chercher dans Développeurs,
// Journaux).
export function messageErreurStripe(erreur: unknown, contexte = "") {
  if (erreur instanceof ErreurVente) return erreur.message;
  if (erreur instanceof ErreurCreem || creemIndisponible(erreur)) {
    console.error(`[offres] Creem a refusé${contexte ? ` (${contexte})` : ""}`, erreur);
    if (creemIndisponible(erreur)) return "Creem ne répond pas pour l’instant. Réessayez dans un instant.";
    if (erreur instanceof ErreurCreem && (erreur.statut === 401 || erreur.statut === 403))
      return `Creem refuse la clé de ce serveur (révoquée, mal recopiée ou sans droit d’écriture sur les produits)${FINE}: vérifiez CREEM_API_KEY.`;
    return "Creem a refusé la demande. Le détail est dans le journal du serveur.";
  }
  if (!(erreur instanceof Stripe.errors.StripeError)) return null;
  console.error(`[offres] Stripe a refusé${contexte ? ` (${contexte})` : ""}`, erreur.type, erreur.code, erreur.requestId ?? "sans requête", erreur.message);
  if (erreur instanceof Stripe.errors.StripePermissionError)
    return `La clé Stripe de ce serveur ne peut pas créer de produits, de prix ni de liens de paiement${FINE}: remplacez-la par une clé restreinte qui a l’écriture sur Products, Prices et Payment Links.`;
  if (erreur instanceof Stripe.errors.StripeAuthenticationError)
    return `Stripe refuse la clé de ce serveur (révoquée ou mal recopiée)${FINE}: vérifiez STRIPE_SECRET_KEY.`;
  if (stripeIndisponible(erreur)) return "Stripe ne répond pas pour l’instant. Réessayez dans un instant.";
  if (erreur.code === "resource_missing")
    return `Le produit ou le lien Stripe de cette offre n’existe plus dans Stripe (supprimé à la main${FINE}?). Le détail est dans le journal du serveur.`;
  return "Stripe a refusé la demande. Le détail est dans le journal du serveur.";
}

// Lien ou objet supprimé dans Stripe (à la main) : il ne se vend plus, rien à éteindre.
const absentDeStripe = (erreur: unknown) => erreur instanceof Stripe.errors.StripeInvalidRequestError && erreur.code === "resource_missing";

// État du lien chez Stripe mémorisé sur la formule (Formule.lienActif), après chaque lecture ou écriture de `active`.
const noterLien = (formuleId: string, lienActif: boolean) => prisma.formule.update({ where: { id: formuleId }, data: { lienActif } });

// Panne passagère de Stripe (réseau, erreur de son côté, limite de débit) : un nouvel essai a des chances de passer.
export function stripeIndisponible(erreur: unknown): boolean {
  return (
    erreur instanceof Stripe.errors.StripeConnectionError ||
    erreur instanceof Stripe.errors.StripeAPIError ||
    erreur instanceof Stripe.errors.StripeRateLimitError
  );
}

const INTERVALLE = { MENSUEL: "month", ANNUEL: "year", ECHEANCES: "month" } as const;

export const OFFRE_ARCHIVEE = `Cette offre est archivée${FINE}: désarchivez-la pour la modifier.`;

// Offre qui peut se vendre : elle existe, n'est pas archivée et donne au moins un tag (sinon un acheteur recevrait un
// accès vide, et le webhook n'aurait rien à ouvrir).
async function lireOffre(id: string) {
  const offre = await prisma.offre.findUnique({
    where: { id },
    select: { id: true, nom: true, stripeProduitId: true, archiveeLe: true, creemTest: true, _count: { select: { tags: true, durees: true } } },
  });
  if (!offre) throw new ErreurVente("Cette offre n’existe plus. Rechargez la page.");
  if (offre.archiveeLe) throw new ErreurVente(OFFRE_ARCHIVEE);
  if (!offre._count.tags)
    throw new ErreurVente(`Cette offre ne donne encore aucun groupe d’accès${FINE}: choisissez d’abord ce qu’elle ouvre (Groupes d’accès donnés).`);
  return offre;
}

// Ce que l'admin et la vitrine montrent d'une formule.
export const CHAMPS_FORMULE = {
  id: true,
  mode: true,
  prixCentimes: true,
  nbEcheances: true,
  essaiJours: true,
  lienPaiement: true,
  enVente: true,
  fournisseur: true,
} satisfies Prisma.FormuleSelect;
export type FormuleVente = Prisma.FormuleGetPayload<{ select: typeof CHAMPS_FORMULE }>;

// `avertissement` : la formule est en place, mais ses liens n'ont pas pu suivre l'état des inscriptions (Stripe).
export type IssueFormule = { formule: FormuleVente; issue: "cree" | "reactive" | "inchange"; avertissement: string | null };

// Ajoute une formule à l'offre, ou remet en vente la même formule retirée. Les prix Stripe ne se modifient pas :
// « changer le prix », c'est ajouter une formule puis retirer l'ancienne (les abonnés en cours gardent la leur).
// - même formule déjà en vente : rien ne change (inchange) ;
// - même formule retirée : son lien d'origine, peut-être déjà collé sur une page de vente, est réactivé (reactive) ;
// - sinon : produit de l'offre (créé à la première formule, renommé comme l'offre), prix et lien neufs (cree).
// Le lien suit ensuite les inscriptions (synchroniserLiens) : sur une offre complète ou terminée, la formule est en
// vente côté LMS mais son lien reste éteint chez Stripe, et se rallume quand les inscriptions rouvrent. Un lien naît
// actif (Stripe n'a pas de lien éteint à la création) : sur une offre fermée, il est éteint aussitôt créé ; un échec est
// rattrapé par le tour des inscriptions, et la page de l'offre montre l'écart.
// Deux onglets qui ajoutent la même formule en même temps : la contrainte unique (offre, formule) tranche, le perdant
// désactive le lien qu'il vient de créer et renvoie la formule gagnante.
// Paiement en plusieurs fois : un prix mensuel égal à une échéance (lib/validations/offres.ts, arrondi au centime
// inférieur), un lien d'abonnement qui dit le nombre d'échéances ; le webhook arrête l'abonnement après la dernière.
// Essai (abonnement mensuel ou annuel seulement) : le lien ouvre l'abonnement en période d'essai
// (subscription_data.trial_period_days), la carte est demandée tout de suite et le premier prélèvement suit l'essai ;
// l'accès s'ouvre dès l'inscription. Avec ou sans essai, ce sont deux formules (deux liens).
export async function ajouterFormule({ offreId, prixCentimes, mode, nbEcheances, essaiJours }: FormuleInput): Promise<IssueFormule> {
  const offre = await lireOffre(offreId);
  const echeances = mode === "ECHEANCES" ? (nbEcheances ?? null) : null;
  if (mode === "ECHEANCES" && !echeances) throw new ErreurVente("Indiquez le nombre d’échéances.");
  // Tous les accès de l'offre sont datés (DureeOffre) : l'abonnement d'un paiement en plusieurs fois n'aurait aucun
  // accès à suivre (lib/acces.ts ne relie pas un accès daté).
  if (mode === "ECHEANCES" && offre._count.durees >= offre._count.tags) {
    throw new ErreurVente(`Cette offre ne donne que des accès à durée limitée${FINE}: vendez-la en une fois ou par abonnement.`);
  }
  if (essaiJours && !avecEssai(mode)) throw new ErreurVente("L’essai gratuit ne vaut que pour un abonnement mensuel ou annuel.");
  const essai = avecEssai(mode) ? (essaiJours ?? null) : null;
  const formule = formuleDe(mode, prixCentimes, echeances, essai);
  const cle = { offreId_formule: { offreId, formule } };
  const etat = await lireEtatDesVentes(offreId);

  const existante = await prisma.formule.findUnique({ where: cle, select: { ...CHAMPS_FORMULE, stripeLienId: true, fournisseur: true } });
  if (existante?.enVente) return { formule: existante, issue: "inchange", avertissement: null };
  // Formule vendue par Creem (retirée puis remise en vente), ou nouvelle formule sur un serveur qui a une clé Creem.
  // Une offre de test ne se vend que par le mode test de Creem, jamais par Stripe.
  if (existante?.fournisseur === "CREEM" || (!existante && (creemActif() || offre.creemTest))) {
    return ajouterFormuleCreem({ offre, formule, mode, prixCentimes, essai, existanteId: existante?.id ?? null, ouvertes: etat?.ouvertes ?? true });
  }
  const s = client();
  if (existante?.stripeLienId) {
    // Un lien créé avant les codes promo les accepte en revenant, avec le texte qui va avec.
    const plan = echeances ? textePlan(prixCentimes, echeances) : null;
    await s.paymentLinks.update(existante.stripeLienId, {
      active: true,
      allow_promotion_codes: true,
      ...(plan ? { custom_text: { submit: { message: plan } } } : {}),
    });
    // Remise en vente simultanée dans un autre onglet : le lien est actif dans les deux cas, il n'y a rien à défaire.
    const formuleLue = await prisma.formule.update({ where: { id: existante.id }, data: { enVente: true, lienActif: true }, select: CHAMPS_FORMULE });
    return { formule: formuleLue, issue: "reactive", avertissement: await suivreInscriptions(offreId) };
  }
  if (existante) throw new Error(`Formule ${existante.id} sans lien Stripe ni produit Creem.`);

  // Le produit porte le nom de l'offre, lu par l'acheteur sur la page de paiement et la facture.
  const produit = offre.stripeProduitId
    ? (await s.products.update(offre.stripeProduitId, { name: offre.nom })).id
    : (await s.products.create({ name: offre.nom, metadata: { [META_OFFRE]: offre.id } }, { idempotencyKey: `lms-produit-offre-${offre.id}` })).id;
  // Rangé dès sa création : le webhook reconnaît les abonnements de l'offre par lui. Deux premières formules simultanées
  // reçoivent le même produit (clé d'idempotence).
  if (!offre.stripeProduitId) await prisma.offre.updateMany({ where: { id: offre.id, stripeProduitId: null }, data: { stripeProduitId: produit } });

  // Prix TTC : sans Stripe Tax, il est encaissé tel quel ; avec, la taxe est comprise dedans.
  const metadata = { [META_OFFRE]: offre.id, ...(echeances ? { [META_ECHEANCES]: String(echeances) } : {}) };
  const prix = await s.prices.create({
    product: produit,
    currency: "eur",
    unit_amount: echeances ? montantEcheance(prixCentimes, echeances) : prixCentimes,
    tax_behavior: "inclusive",
    ...(mode === "UNIQUE" ? {} : { recurring: { interval: INTERVALLE[mode] } }),
    ...(echeances ? { nickname: `${offre.nom}, ${libelleEcheances(prixCentimes, echeances)}` } : {}),
    metadata,
  });
  const plan = echeances ? textePlan(prixCentimes, echeances) : null;
  // L'adresse e-mail est toujours demandée par la page de paiement de Stripe. Les codes promo se créent dans Stripe
  // (Coupons) : un code à 100 % ouvre l'accès comme un paiement (session « no_payment_required », webhook).
  const lien = await s.paymentLinks.create({
    line_items: [{ price: prix.id, quantity: 1 }],
    allow_promotion_codes: true,
    metadata,
    after_completion: { type: "redirect", redirect: { url: retourApresPaiement() } },
    inactive_message: `Cette offre n’est plus en vente. Une question${FINE}? Écrivez à ${(await lireReglages()).contact}.`,
    ...(plan ? { custom_text: { submit: { message: plan } } } : {}),
    ...(mode === "UNIQUE"
      ? { invoice_creation: { enabled: true }, customer_creation: "always" as const }
      : { subscription_data: { metadata, ...(plan ? { description: plan } : {}), ...(essai ? { trial_period_days: essai } : {}) } }),
  });
  // Offre fermée (date passée, complète) : le lien neuf ne doit pas se vendre.
  let lienActif = true;
  if (etat && !etat.ouvertes) {
    try {
      await s.paymentLinks.update(lien.id, { active: false });
      lienActif = false;
    } catch (erreur) {
      console.error(`[offres] lien ${lien.id} créé actif sur l'offre fermée ${offreId} : le tour des inscriptions l'éteindra`, erreur);
    }
  }

  try {
    const creee = await prisma.formule.create({
      data: {
        offreId,
        formule,
        mode,
        prixCentimes,
        nbEcheances: echeances,
        essaiJours: essai,
        stripePrixId: prix.id,
        stripeLienId: lien.id,
        lienPaiement: lien.url,
        lienActif,
      },
      select: CHAMPS_FORMULE,
    });
    return { formule: creee, issue: "cree", avertissement: await suivreInscriptions(offreId) };
  } catch (erreur) {
    // Formule non enregistrée : notre lien et notre prix, jamais montrés, s'éteignent (un lien actif inconnu du LMS
    // ouvrirait encore des accès, et aucun tour ne le relirait).
    const eteindreOrphelins = async () => {
      await s.paymentLinks.update(lien.id, { active: false }).catch((e: unknown) => console.error("[offres] lien orphelin non désactivé", lien.id, e));
      await s.prices.update(prix.id, { active: false }).catch((e: unknown) => console.error("[offres] prix orphelin non archivé", prix.id, e));
    };
    const gagnante =
      erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002"
        ? await prisma.formule.findUnique({ where: cle, select: CHAMPS_FORMULE })
        : null;
    await eteindreOrphelins();
    if (!gagnante) throw erreur;
    // L'autre onglet a créé la même formule juste avant : la sienne reste.
    return { formule: gagnante, issue: "inchange", avertissement: null };
  }
}

// Formule vendue par Creem : un produit Creem par formule (lib/creem.ts), TTC, à la clé « lms-formule-<id> ».
// - remise en vente d'une formule Creem retirée : son produit est réécrit à sa clé et remis actif (même boutique : même
//   page produit ; autre boutique, après un changement de clé : produit créé là, la formule suit) ;
// - offre de test (Offre.creemTest) : tout passe par la clé du mode test de Creem (lib/creem.ts) ;
// - nouvelle formule : l'identifiant de la formule est tiré d'avance pour servir de clé au produit, le produit est écrit
//   (rejouable sans doublon), puis la formule enregistrée. Deux onglets qui ajoutent la même formule : la contrainte
//   unique tranche et le produit du perdant est archivé.
// Le paiement en plusieurs fois n'existe pas chez Creem (pas d'arrêt programmé d'un abonnement après n prélèvements) :
// refusé. Sur une offre fermée (date passée, complète), le produit naît archivé ; le tour des inscriptions le rallume
// quand elles rouvrent.
async function ajouterFormuleCreem(input: {
  offre: { id: string; nom: string; creemTest: boolean };
  formule: string;
  mode: FormuleInput["mode"];
  prixCentimes: number;
  essai: number | null;
  existanteId: string | null;
  ouvertes: boolean;
}): Promise<IssueFormule> {
  const { offre, mode } = input;
  const test = offre.creemTest;
  exigerCreem(test);
  if (mode === "ECHEANCES")
    throw new ErreurVente(`Le paiement en plusieurs fois n’est pas proposé par Creem${FINE}: vendez cette offre en une fois ou par abonnement.`);
  const libelle = mode === "UNIQUE" ? "paiement unique" : mode === "MENSUEL" ? "abonnement mensuel" : "abonnement annuel";
  const ecrire = (formuleId: string) =>
    ecrireProduitFormule({
      formuleId,
      offreId: offre.id,
      nom: offre.nom,
      description: `${offre.nom}, ${libelle} de ${formaterPrix(input.prixCentimes)} TTC${input.essai ? `, ${input.essai} jours offerts` : ""}.`,
      prixCentimes: input.prixCentimes,
      mode,
      essaiJours: input.essai,
      actif: input.ouvertes,
      retour: retourApresPaiementCreem(),
      test,
    });
  const pageProduit = (produit: { id: string; product_url?: string | null }) => produit.product_url ?? `https://www.creem.io/payment/${produit.id}`;
  // Remise en vente : le produit entier est réécrit à sa clé (lms-formule-<id>). Même boutique Creem : le même produit,
  // remis actif. Clé Creem changée pour une autre boutique : le produit y est créé, et la formule suit son nouvel
  // identifiant et sa nouvelle page.
  if (input.existanteId) {
    const produit = await ecrire(input.existanteId);
    const formuleLue = await prisma.formule.update({
      where: { id: input.existanteId },
      data: { enVente: true, lienActif: input.ouvertes, creemProduitId: produit.id, lienPaiement: pageProduit(produit) },
      select: CHAMPS_FORMULE,
    });
    return { formule: formuleLue, issue: "reactive", avertissement: await suivreInscriptions(offre.id) };
  }
  const id = randomUUID();
  const produit = await ecrire(id);
  try {
    const creee = await prisma.formule.create({
      data: {
        id,
        offreId: offre.id,
        formule: input.formule,
        mode,
        prixCentimes: input.prixCentimes,
        nbEcheances: null,
        essaiJours: input.essai,
        fournisseur: "CREEM",
        creemProduitId: produit.id,
        lienPaiement: pageProduit(produit),
        lienActif: input.ouvertes,
      },
      select: CHAMPS_FORMULE,
    });
    return { formule: creee, issue: "cree", avertissement: await suivreInscriptions(offre.id) };
  } catch (erreur) {
    await reglerStatutProduit(id, false, test).catch((e: unknown) => console.error("[offres] produit Creem orphelin non archivé", produit.id, e));
    const gagnante =
      erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002"
        ? await prisma.formule.findUnique({ where: { offreId_formule: { offreId: offre.id, formule: input.formule } }, select: CHAMPS_FORMULE })
        : null;
    if (!gagnante) throw erreur;
    return { formule: gagnante, issue: "inchange", avertissement: null };
  }
}

// Remettre en vente une formule retirée : la même formule, donc son lien d'origine (ajouterFormule, cas « reactive »).
// Rend aussi l'offre de la formule (pages à rafraîchir).
export async function remettreFormuleEnVente(formuleId: string): Promise<IssueFormule & { offreId: string }> {
  const formule = await prisma.formule.findUnique({
    where: { id: formuleId },
    select: { offreId: true, mode: true, prixCentimes: true, nbEcheances: true, essaiJours: true },
  });
  if (!formule) throw new ErreurVente("Cette formule n’existe plus. Rechargez la page.");
  return { ...(await ajouterFormule(formule)), offreId: formule.offreId };
}

// Sur la page de paiement, un prix mensuel se lit comme un abonnement sans fin : le texte sous le bouton et la
// description de l'abonnement (reçus, portail client) disent qu'il s'arrête seul après la dernière échéance. Les
// montants sont ceux du prix : un code promo les baisse, Stripe affiche la remise au-dessus.
function textePlan(prixCentimes: number, echeances: number) {
  const echeance = montantEcheance(prixCentimes, echeances);
  return `Paiement en ${echeances} fois${FINE}: ${echeances} prélèvements mensuels de ${formaterPrix(echeance)}, soit ${formaterPrix(echeance * echeances)} au total avant code promo. Les prélèvements s’arrêtent seuls après le dernier, et l’accès reste ouvert.`;
}

// Retirer une formule : son lien est désactivé (Stripe affiche alors inactive_message), produit et prix restent pour la
// remettre en vente plus tard. Les abonnés en cours ne sont pas touchés : leur abonnement continue jusqu'à ce qu'ils le
// résilient (ou, en plusieurs fois, jusqu'à la dernière échéance). Les autres formules de l'offre restent en vente.
// La base d'abord : la formule sort de la vente (vitrine, /acheter, page de l'offre) même si Stripe ne répond pas ; son
// lien resté actif est alors éteint par le tour des inscriptions (la page de l'offre montre l'écart) et l'admin le lit
// en avertissement. Un lien supprimé dans Stripe compte comme éteint (journal). Sans clé Stripe, rien n'éteindrait le
// lien : refusé avant d'écrire. Rend l'offre de la formule (pages à rafraîchir).
export async function retirerFormule(formuleId: string): Promise<{ offreId: string; avertissement: string | null }> {
  const formule = await prisma.formule.findUnique({
    where: { id: formuleId },
    select: { offreId: true, stripeLienId: true, enVente: true, fournisseur: true, offre: { select: { creemTest: true } } },
  });
  if (!formule) throw new ErreurVente("Cette formule n’existe plus. Rechargez la page.");
  if (!formule.enVente) throw new ErreurVente("Cette formule n’est déjà plus en vente. Rechargez la page.");
  if (formule.fournisseur === "CREEM") {
    exigerCreem(formule.offre.creemTest);
    await prisma.formule.update({ where: { id: formuleId }, data: { enVente: false } });
    try {
      await reglerStatutProduit(formuleId, false, formule.offre.creemTest);
    } catch (erreur) {
      console.error(`[offres] produit Creem non archivé au retrait de la formule ${formuleId}`, erreur);
      const raison = messageErreurStripe(erreur, `formule ${formuleId}`) ?? "erreur inattendue, détail dans le journal du serveur.";
      return {
        offreId: formule.offreId,
        avertissement: `La formule est retirée de la vente, mais son produit n’a pas pu être archivé chez Creem${FINE}: ${raison} Il le sera dans quelques minutes.`,
      };
    }
    await noterLien(formuleId, false);
    return { offreId: formule.offreId, avertissement: null };
  }
  const s = client();
  if (!formule.stripeLienId) throw new Error(`Formule Stripe ${formuleId} sans lien.`);
  // Retirée entre-temps dans un autre onglet : le lien s'éteint dans les deux cas.
  await prisma.formule.update({ where: { id: formuleId }, data: { enVente: false } });
  try {
    await s.paymentLinks.update(formule.stripeLienId, { active: false });
  } catch (erreur) {
    if (!absentDeStripe(erreur)) {
      console.error(`[offres] lien ${formule.stripeLienId} non désactivé au retrait de la formule ${formuleId}`, erreur);
      const raison = messageErreurStripe(erreur, `formule ${formuleId}`) ?? "erreur inattendue, détail dans le journal du serveur.";
      return {
        offreId: formule.offreId,
        avertissement: `La formule est retirée de la vente, mais son lien n’a pas pu être désactivé chez Stripe${FINE}: ${raison} Il le sera dans quelques minutes.`,
      };
    }
    console.error(`[offres] lien ${formule.stripeLienId} absent de Stripe au retrait de la formule ${formuleId} : compté comme éteint`);
  }
  await noterLien(formuleId, false);
  return { offreId: formule.offreId, avertissement: null };
}

// ---------- Archivage ----------

// Archiver une offre : ses formules sont retirées de la vente, sa vitrine du catalogue, et l'offre devient non
// modifiable ; puis ses liens de paiement sont éteints chez Stripe (synchroniserLiens, qui traite une offre archivée
// comme fermée). La base d'abord : l'offre ne se vend plus côté LMS même si Stripe ne répond pas ; un lien resté actif
// est éteint par le tour des inscriptions, la page de l'offre montre l'écart, et l'admin le lit en avertissement. Sans
// clé Stripe, rien n'éteindrait les liens : refusé avant d'écrire. Les accès en cours et les abonnements ne changent
// pas. Un lien supprimé dans Stripe est passé (journal). Rend l'adresse de la vitrine (à invalider).
export async function archiverOffre(offreId: string): Promise<{ deja: boolean; slug: string; avertissement: string | null }> {
  const offre = await prisma.offre.findUnique({ where: { id: offreId }, select: { archiveeLe: true, slug: true, _count: { select: { formules: true } } } });
  if (!offre) throw new ErreurVente("Cette offre n’existe plus. Rechargez la page.");
  if (offre.archiveeLe) return { deja: true, slug: offre.slug, avertissement: null };
  if (offre._count.formules) await exigerPrestataires(offreId);
  await prisma.$transaction([
    prisma.formule.updateMany({ where: { offreId }, data: { enVente: false } }),
    prisma.offre.update({ where: { id: offreId }, data: { archiveeLe: new Date(), publiee: false } }),
  ]);
  if (!offre._count.formules) return { deja: false, slug: offre.slug, avertissement: null };
  try {
    await synchroniserLiens(offreId);
    return { deja: false, slug: offre.slug, avertissement: null };
  } catch (erreur) {
    console.error(`[offres] liens de l'offre archivée ${offreId} pas tous éteints`, erreur);
    const raison = messageErreurStripe(erreur, `offre ${offreId}`) ?? "erreur inattendue, détail dans le journal du serveur.";
    return {
      deja: false,
      slug: offre.slug,
      avertissement: `L’offre est archivée, mais ses liens de paiement n’ont pas tous pu être désactivés chez Stripe${FINE}: ${raison} Ils le seront dans quelques minutes.`,
    };
  }
}

// Désarchiver : l'offre redevient modifiable, sans rien remettre en vente ni republier tout seul. Rend l'adresse de la
// vitrine (à invalider).
export async function desarchiverOffre(offreId: string): Promise<{ slug: string }> {
  try {
    return await prisma.offre.update({ where: { id: offreId }, data: { archiveeLe: null }, select: { slug: true } });
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025")
      throw new ErreurVente("Cette offre n’existe plus. Rechargez la page.");
    throw erreur;
  }
}

// ---------- Inscriptions : date de fin et places (lib/ventes.ts) ----------

export type LienSynchronise = { formuleId: string; lienId: string; actif: boolean };

// Liens de paiement d'une offre alignés sur ses inscriptions : un lien est actif chez Stripe si et seulement si sa
// formule est en vente, l'offre n'est pas archivée et les inscriptions sont ouvertes (date de fin pas passée, places
// restantes ; lib/ventes.ts). Chaque lien est relu chez Stripe (son état réel, même changé à la main ou par un autre
// processus) et seul celui qui doit changer est écrit ; l'état lu ou écrit est mémorisé sur la formule
// (Formule.lienActif, écart montré sur la page de l'offre). Appelée après l'ajout ou la remise en vente d'une formule,
// le réglage des inscriptions dans l'admin, un participant ajouté, l'ouverture d'un accès par achat (la dernière place
// prise éteint les liens), l'archivage, « Réaligner » et le tour des inscriptions (instrumentation.ts) : jamais à
// l'affichage d'une page. Retourne l'état des inscriptions (null si l'offre n'existe plus) et les liens changés. Un lien
// supprimé dans Stripe ne se vend plus : il est passé (journal) et noté éteint. Un autre refus de Stripe n'arrête pas
// les autres liens ; le premier est levé à la fin, les liens changés le restent.
export async function synchroniserLiens(offreId: string, maintenant = new Date()): Promise<{ etat: EtatVentes | null; changes: LienSynchronise[] }> {
  const [etat, offre] = await Promise.all([
    lireEtatDesVentes(offreId, maintenant),
    prisma.offre.findUnique({
      where: { id: offreId },
      select: {
        archiveeLe: true,
        creemTest: true,
        formules: {
          orderBy: { createdAt: "asc" },
          select: { id: true, stripeLienId: true, creemProduitId: true, fournisseur: true, enVente: true, lienActif: true },
        },
      },
    }),
  ]);
  const formules = offre?.formules ?? [];
  if (!etat || !formules.length) return { etat, changes: [] };
  const archivee = offre?.archiveeLe != null;
  const s = formules.some((f) => f.fournisseur === "STRIPE") ? client() : null;
  const resultats = await Promise.allSettled(
    formules.map(async (formule): Promise<LienSynchronise | null> => {
      const voulu = formule.enVente && etat.ouvertes && !archivee;
      if (formule.fournisseur === "CREEM") return synchroniserProduitCreem(formule, voulu, offre?.creemTest ?? false);
      if (!s || !formule.stripeLienId) return null;
      let actif: boolean;
      try {
        actif = (await s.paymentLinks.retrieve(formule.stripeLienId)).active;
      } catch (erreur) {
        if (!absentDeStripe(erreur)) throw erreur;
        console.error(`[offres] lien ${formule.stripeLienId} (formule ${formule.id}) absent de Stripe : passé`);
        if (formule.lienActif !== false) await noterLien(formule.id, false);
        return null;
      }
      // L'état lu est noté d'abord : si l'écriture qui suit échoue, la page de l'offre montre le vrai écart.
      if (formule.lienActif !== actif) await noterLien(formule.id, actif);
      if (actif === voulu) return null;
      await s.paymentLinks.update(formule.stripeLienId, { active: voulu });
      await noterLien(formule.id, voulu);
      return { formuleId: formule.id, lienId: formule.stripeLienId, actif: voulu };
    }),
  );
  const changes: LienSynchronise[] = [];
  let echec: unknown = null;
  resultats.forEach((r, i) => {
    if (r.status === "fulfilled") {
      if (r.value) changes.push(r.value);
    } else {
      console.error(`[offres] lien ${formules[i].stripeLienId ?? formules[i].creemProduitId} (formule ${formules[i].id}) non synchronisé`, r.reason);
      echec ??= r.reason;
    }
  });
  const raison = archivee ? "offre archivée" : (etat.raison ?? "inscriptions ouvertes");
  if (changes.length)
    console.info(
      `[offres] liens de l'offre ${offreId} réalignés (${raison})`,
      changes.map((c) => `${c.lienId} ${c.actif ? "rallumé" : "éteint"}`),
    );
  if (echec) throw echec;
  return { etat, changes };
}

// Produit Creem d'une formule aligné comme un lien Stripe : relu (son statut réel), écrit seulement s'il doit changer,
// l'état noté sur la formule. Un produit introuvable chez Creem ne se vend plus : passé et noté éteint.
async function synchroniserProduitCreem(
  formule: { id: string; creemProduitId: string | null; lienActif: boolean | null },
  voulu: boolean,
  test: boolean,
): Promise<LienSynchronise | null> {
  if (!formule.creemProduitId) return null;
  exigerCreem(test);
  let actif: boolean;
  try {
    actif = (await lireProduit(formule.creemProduitId, test)).status === "active";
  } catch (erreur) {
    if (!(erreur instanceof ErreurCreem && erreur.statut === 404)) throw erreur;
    console.error(`[offres] produit Creem ${formule.creemProduitId} (formule ${formule.id}) introuvable : passé`);
    if (formule.lienActif !== false) await noterLien(formule.id, false);
    return null;
  }
  if (formule.lienActif !== actif) await noterLien(formule.id, actif);
  if (actif === voulu) return null;
  await reglerStatutProduit(formule.id, voulu, test);
  await noterLien(formule.id, voulu);
  return { formuleId: formule.id, lienId: formule.creemProduitId, actif: voulu };
}

// Suite d'un avertissement de liens non alignés : le tour des inscriptions ne tourne qu'avec une clé Stripe.
export const rattrapageDesLiens = () => (clientStripe() || creemActif() ? " Ils se réaligneront dans quelques minutes." : "");

// Après une formule ajoutée ou remise en vente : la formule est enregistrée quoi qu'il arrive, un refus de Stripe ici
// devient un avertissement sur la page de l'offre.
async function suivreInscriptions(offreId: string) {
  try {
    await synchroniserLiens(offreId);
    return null;
  } catch (erreur) {
    console.error("[offres] liens non alignés sur les inscriptions", offreId, erreur);
    const raison = messageErreurStripe(erreur, `offre ${offreId}`) ?? "erreur inattendue, détail dans le journal du serveur.";
    return `La formule est en place, mais ses liens n’ont pas pu suivre l’état des inscriptions${FINE}: ${raison}${rattrapageDesLiens()}`;
  }
}

// Tour des inscriptions (instrumentation.ts), toutes les 5 minutes : les liens de toute offre qui a une formule suivent
// leur état voulu. La date passée les éteint ; une place prise ou libérée hors achat (accès donné, retiré à la main ou
// par l'API d'accès, fin d'abonnement) les éteint ou les rallume ; un lien qu'une écriture n'a pas pu éteindre (retrait
// d'une formule, archivage, Stripe injoignable) ou qu'on a rallumé à la main dans Stripe est remis en place. Une offre
// archivée depuis plus de 7 jours n'est plus relue (ses liens ont eu le temps d'être éteints).
const TOUR_INSCRIPTIONS_MS = 5 * 60_000;
const ARCHIVEE_RELUE_MS = 7 * 86_400_000;

export async function suivreLesInscriptions(maintenant = new Date()) {
  if (!clientStripe() && !creemActif() && !creemActif(true)) return;
  const offres = await prisma.offre.findMany({
    where: {
      formules: { some: {} },
      OR: [{ archiveeLe: null }, { archiveeLe: { gt: new Date(maintenant.getTime() - ARCHIVEE_RELUE_MS) } }],
    },
    select: { id: true },
  });
  for (const { id } of offres) await synchroniserLiens(id, maintenant).catch((erreur: unknown) => console.error("[offres] tour des inscriptions", id, erreur));
}

const globale = globalThis as unknown as { tourInscriptions?: ReturnType<typeof setInterval> };

export function demarrerSuiviInscriptions() {
  if (globale.tourInscriptions) return;
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("offres", suivreLesInscriptions);
    } finally {
      enCours = false;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[offres] tour des inscriptions en échec", erreur));
  globale.tourInscriptions = setInterval(lancer, TOUR_INSCRIPTIONS_MS);
  globale.tourInscriptions.unref();
  lancer();
}

// Offre renommée alors qu'elle a déjà été vendue : le produit Stripe suit, pour la page de paiement et les factures.
// Un échec n'empêche pas le changement de nom (déjà enregistré) : il revient en avertissement, et la prochaine formule
// ajoutée resynchronise le produit. Ne lève pas.
export async function renommerProduit(offreId: string, nom: string): Promise<string | null> {
  const avertissementCreem = await renommerProduitsCreem(offreId, nom);
  const avertissementStripe = await renommerProduitStripe(offreId, nom);
  return [avertissementStripe, avertissementCreem].filter(Boolean).join(" ") || null;
}

// Les produits Creem de l'offre (un par formule) prennent le nouveau nom.
async function renommerProduitsCreem(offreId: string, nom: string): Promise<string | null> {
  const formules = await prisma.formule.findMany({ where: { offreId, fournisseur: "CREEM" }, select: { id: true, offre: { select: { creemTest: true } } } });
  const test = formules[0]?.offre.creemTest ?? false;
  if (!formules.length || !creemActif(test)) return null;
  const echecs = (await Promise.allSettled(formules.map((f) => renommerProduitFormule(f.id, nom, test)))).filter((r) => r.status === "rejected");
  if (!echecs.length) return null;
  console.error(
    "[offres] produits Creem non renommés",
    offreId,
    echecs.map((r) => (r as PromiseRejectedResult).reason),
  );
  return `${echecs.length > 1 ? "Des produits Creem gardent" : "Un produit Creem garde"} l’ancien nom (page de paiement, reçus)${FINE}: renommez de nouveau l’offre dans un instant.`;
}

async function renommerProduitStripe(offreId: string, nom: string): Promise<string | null> {
  let produit: string | null = null;
  try {
    produit = (await prisma.offre.findUnique({ where: { id: offreId }, select: { stripeProduitId: true } }))?.stripeProduitId ?? null;
    const stripe = clientStripe();
    if (!produit || !stripe) return null;
    await stripe.products.update(produit, { name: nom });
    return null;
  } catch (erreur) {
    console.error("[offres] produit non renommé", offreId, produit, erreur);
    const raison = messageErreurStripe(erreur, `offre ${offreId}, produit ${produit}`) ?? "erreur inattendue, détail dans le journal du serveur.";
    return `Le produit Stripe garde l’ancien nom (page de paiement, factures)${FINE}: ${raison} Il prendra le nouveau à la prochaine formule ajoutée.`;
  }
}

// ---------- Webhook ----------

// Nombre d'échéances tel que le portent les métadonnées (lien, session, abonnement).
const echeancesMetaSchema = z
  .string()
  .regex(/^\d{1,2}$/)
  .transform(Number)
  .pipe(z.number().int().min(ECHEANCES_MIN).max(ECHEANCES_MAX));
const idMeta = z.string().min(1).max(40);

// Champs lus sur une session de paiement venue d'un lien d'offre. Stripe signe l'événement, mais la forme est
// revérifiée : une session sans adresse ou sans abonnement ne doit pas ouvrir un accès bancal.
const sessionOffreSchema = z.object({
  id: z.string().startsWith("cs_"),
  mode: z.enum(["payment", "subscription"]),
  payment_status: z.string(),
  metadata: z.object({
    // Absent hors paiement en plusieurs fois
    [META_ECHEANCES]: echeancesMetaSchema.optional(),
  }),
  // Seule l'adresse est indispensable : un champ facultatif absent ne doit pas bloquer l'accès d'un paiement reçu.
  customer_details: z.object({ email: z.string().trim().toLowerCase().pipe(z.email()), name: z.string().nullish() }),
  subscription: z.string().startsWith("sub_").nullable(),
  // Identifiant du compte de l'élève connecté qui achète depuis la vitrine du LMS (ajouté au lien de paiement). Illisible :
  // ignoré, l'accès s'ouvre alors par l'adresse saisie au paiement, comme pour un achat depuis le site.
  client_reference_id: z.string().trim().min(1).max(200).nullish().catch(null),
});
export type SessionOffre = z.infer<typeof sessionOffreSchema> & {
  offreId: string;
  // Nombre d'échéances de l'achat (métadonnée, sinon la formule payée), null hors paiement en plusieurs fois
  nbEcheances: number | null;
};

// Offre que donne un ancien lien ou abonnement de tag (lms_tag_id, d'avant les offres) : celle qui donne ce tag, s'il
// n'y en a qu'une ; sinon impossible de choisir, l'erreur remonte (500, Stripe réessaie, journal).
async function offreDuTagVendu(tagId: string) {
  const offres = await prisma.offre.findMany({ where: { tags: { some: { id: tagId } } }, select: { id: true, nom: true }, take: 2 });
  if (offres.length !== 1)
    throw new Error(`Tag ${tagId} : ${offres.length ? "donné par plusieurs offres" : "donné par aucune offre"}, impossible de savoir laquelle a été vendue.`);
  return offres[0];
}

// Offre et formule payées par un lien : la formule par le lien lui-même (Formule.stripeLienId), sinon l'offre par la
// métadonnée lms_offre_id, sinon (liens d'avant les offres) par lms_tag_id. Null : lien qui n'est pas une vente du LMS.
async function venteDuLien(lien: string, metadata: Record<string, string>) {
  const formule = await prisma.formule.findUnique({ where: { stripeLienId: lien }, select: { offreId: true, mode: true, nbEcheances: true } });
  if (formule) return { offreId: formule.offreId, nbEcheances: formule.mode === "ECHEANCES" ? formule.nbEcheances : null };
  const offreId = idMeta.safeParse(metadata[META_OFFRE]);
  if (offreId.success) {
    // Une offre qui a eu une formule ne se supprime pas : son absence est une anomalie à voir (500, journal).
    if (!(await prisma.offre.findUnique({ where: { id: offreId.data }, select: { id: true } })))
      throw new Error(`Lien ${lien} : offre ${offreId.data} introuvable.`);
    return { offreId: offreId.data, nbEcheances: null };
  }
  const tagId = idMeta.safeParse(metadata[META_TAG]);
  if (tagId.success) return { offreId: (await offreDuTagVendu(tagId.data)).id, nbEcheances: null };
  return null;
}

// Session venue d'un lien d'offre du LMS, ou null : les ventes du site (Embedded Checkout, ouvertes par l'automatisation)
// n'ont pas de lien de paiement, et un autre lien n'est pas reconnu : toutes deux sont ignorées. Lève une erreur si la
// session d'offre est incomplète.
export async function lireSessionOffre(session: Stripe.Checkout.Session): Promise<SessionOffre | null> {
  const lien = typeof session.payment_link === "string" ? session.payment_link : (session.payment_link?.id ?? null);
  if (!lien) return null;
  const vente = await venteDuLien(lien, session.metadata ?? {});
  if (!vente) return null;
  const lue = sessionOffreSchema.safeParse({
    ...session,
    metadata: session.metadata ?? {},
    subscription: typeof session.subscription === "string" ? session.subscription : (session.subscription?.id ?? null),
  });
  if (!lue.success) throw new Error(`Session ${session.id} incomplète : ${lue.error.message}`);
  if (lue.data.mode === "subscription" && !lue.data.subscription) throw new Error(`Session ${session.id} sans abonnement.`);
  const nbEcheances = lue.data.metadata[META_ECHEANCES] ?? vente.nbEcheances;
  if (nbEcheances && lue.data.mode !== "subscription") throw new Error(`Session ${session.id} : échéances sans abonnement.`);
  return { ...lue.data, offreId: vente.offreId, nbEcheances };
}

// Nom saisi à la page de paiement (souvent celui de la carte, parfois en capitales) : « JEAN DUPONT » devient
// « Jean Dupont ». Un élève ne change pas son nom lui-même.
export function nomDeLAcheteur(nom: string | null | undefined) {
  const propre = nom?.trim().replace(/\s+/g, " ").slice(0, 120);
  if (!propre) return undefined;
  return propre === propre.toUpperCase() ? propre.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (c) => c.toUpperCase()) : propre;
}

// Paiement reçu : un accès par tag de l'offre (lib/acces.ts, ouvrirAccesParOffre : élève créé s'il n'existe pas, origine
// ACHAT, référence = session, offre retenue, idempotent, un seul e-mail de bienvenue), reliés à l'abonnement s'il y en
// a un. Acheté depuis le LMS par un élève connecté (client_reference_id = son compte) : les accès s'ouvrent sur ce
// compte, même s'il a tapé une autre adresse chez Stripe ; un compte inconnu (supprimé entre-temps) ou un achat depuis
// le site : par l'adresse saisie au paiement. Un lien recopié avec l'identifiant d'un autre ne fait qu'offrir l'accès à
// ce compte.
export async function ouvrirAccesOffre(session: SessionOffre) {
  const compte = session.client_reference_id
    ? await prisma.user.findUnique({ where: { id: session.client_reference_id }, select: { email: true, name: true } })
    : null;
  return ouvrirAccesParOffre({
    email: compte?.email ?? session.customer_details.email,
    // Le nom ne sert qu'à créer un élève.
    nom: compte ? compte.name.trim().slice(0, 120) || undefined : nomDeLAcheteur(session.customer_details.name),
    offreId: session.offreId,
    origine: "ACHAT",
    reference: session.id,
    abonnementStripeId: session.subscription ?? undefined,
    // Abonnement mensuel ou annuel : il règle la durée des accès. Paiement en une fois ou en plusieurs fois : les durées
    // de l'offre s'appliquent (lib/acces.ts).
    sansDurees: session.mode === "subscription" && !session.nbEcheances,
    envoyerEmail: true,
    // Le webhook applique les automatisations après sa réponse (app/api/webhooks/stripe)
    automatisationsApres: true,
  });
}

// Paiement différé (prélèvement SEPA, session « unpaid ») d'un élève connecté qui a acheté depuis la vitrine
// (client_reference_id = son compte) : l'accès s'ouvrira à l'encaissement (async_payment_succeeded). L'activité
// « achat.paiement_differe » (session, nom de l'offre), une par session, permet à la page de bienvenue de le lui dire.
// Un compte inconnu (achat depuis le site, compte supprimé) ne note rien. Rend vrai si l'activité vient d'être écrite.
export async function noterPaiementDiffere(session: SessionOffre) {
  if (!session.client_reference_id) return false;
  const [compte, offre] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.client_reference_id }, select: { id: true } }),
    prisma.offre.findUnique({ where: { id: session.offreId }, select: { nom: true } }),
  ]);
  if (!compte || !offre) return false;
  // Les deux événements d'une session (ou deux livraisons) peuvent arriver ensemble : verrou par session.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`paiement_differe:${session.id}`}))`;
    const deja = await tx.activite.findFirst({
      where: { userId: compte.id, type: "achat.paiement_differe", details: { path: ["session"], equals: session.id } },
      select: { id: true },
    });
    if (deja) return false;
    await tx.activite.create({ data: { userId: compte.id, type: "achat.paiement_differe", details: { session: session.id, offre: offre.nom } } });
    return true;
  });
}

// Offre que paie cet abonnement : par son produit (Offre.stripeProduitId), sinon par la métadonnée lms_offre_id (ou
// lms_tag_id d'un ancien lien) recopiée du lien ; null pour un abonnement qui n'est pas une vente du LMS.
export async function offreDeLAbonnement(abonnement: Stripe.Subscription): Promise<{ id: string; nom: string } | null> {
  const produits = abonnement.items.data.map((item) => (typeof item.price.product === "string" ? item.price.product : item.price.product.id));
  const parProduit = produits.length ? await prisma.offre.findFirst({ where: { stripeProduitId: { in: produits } }, select: { id: true, nom: true } }) : null;
  if (parProduit) return parProduit;
  const offreId = idMeta.safeParse(abonnement.metadata?.[META_OFFRE]);
  if (offreId.success) return prisma.offre.findUnique({ where: { id: offreId.data }, select: { id: true, nom: true } });
  const tagId = idMeta.safeParse(abonnement.metadata?.[META_TAG]);
  return tagId.success ? offreDuTagVendu(tagId.data) : null;
}

// ---------- Paiement en plusieurs fois ----------

// Nombre d'échéances d'un abonnement vendu en plusieurs fois (métadonnée recopiée du lien), ou null.
export function echeancesDeLAbonnement(abonnement: Stripe.Subscription) {
  const brut = abonnement.metadata?.[META_ECHEANCES];
  if (brut === undefined) return null;
  const lu = echeancesMetaSchema.safeParse(brut);
  if (!lu.success) console.error(`[offres] abonnement ${abonnement.id} : nombre d'échéances illisible (${brut}), ignoré.`);
  return lu.success ? lu.data : null;
}

// Même jour du mois et même heure (UTC), `mois` plus tard ; le jour se ramène au dernier du mois s'il n'existe pas
// (31 janvier + 1 mois = 28 ou 29 février). C'est la règle de Stripe pour les périodes mensuelles, comptées depuis le
// début de l'abonnement et non de proche en proche (31 janvier, 28 février, puis 31 mars).
export function ajouterMoisUTC(instant: Date, mois: number) {
  const annee = instant.getUTCFullYear();
  const rang = instant.getUTCMonth() + mois;
  const dernierJour = new Date(Date.UTC(annee, rang + 1, 0)).getUTCDate();
  return new Date(Date.UTC(annee, rang, Math.min(instant.getUTCDate(), dernierJour), instant.getUTCHours(), instant.getUTCMinutes(), instant.getUTCSeconds()));
}

// Fin de la n-ième période mensuelle : l'instant où Stripe facturerait l'échéance n + 1. L'abonnement s'arrête
// exactement là, sans marge : Stripe facture au prorata une période raccourcie par cancel_at (avant cette fin, la
// dernière échéance serait amputée ; après, il prélèverait quelques heures de la période suivante).
// Contrôle : la période en cours doit tomber sur la grille comptée depuis le début, sinon on ne pose rien de faux.
export function finDesEcheances(abonnement: Stripe.Subscription, nbEcheances: number) {
  const debut = new Date(abonnement.start_date * 1000);
  const finEnCours = abonnement.items.data[0]?.current_period_end;
  if (!finEnCours) throw new Error(`Abonnement ${abonnement.id} : aucune date de fin de période.`);
  const surLaGrille = Array.from({ length: nbEcheances }, (_, i) => ajouterMoisUTC(debut, i + 1).getTime() / 1000).includes(finEnCours);
  if (!surLaGrille)
    throw new Error(`Abonnement ${abonnement.id} : la période en cours (fin ${finEnCours}) ne suit pas la grille mensuelle depuis ${abonnement.start_date}.`);
  return ajouterMoisUTC(debut, nbEcheances);
}

const ARRETE = ["canceled", "incomplete_expired"];

// Après le paiement d'un lien en plusieurs fois (accès déjà ouverts, un par tag de l'offre, reliés à l'abonnement) : la
// date de fin est enregistrée sur tous ces accès AVANT d'être posée chez Stripe, pour que l'événement d'abonnement
// déclenché par cette écriture la trouve et ne leur donne pas de fin (lib/lab.ts). Idempotent : un nouvel essai retrouve
// la même date. Une résiliation de l'élève déjà programmée plus tôt (portail client) n'est pas écrasée.
export async function planifierEcheances(abonnementId: string, nbEcheances: number) {
  const s = client();
  const abonnement = await s.subscriptions.retrieve(abonnementId);
  const fin = finDesEcheances(abonnement, nbEcheances);
  const secondes = Math.round(fin.getTime() / 1000);
  const { count } = await prisma.acces.updateMany({ where: { abonnementStripeId: abonnementId }, data: { echeancesFinPrevue: fin } });
  if (!count) throw new Error(`Abonnement ${abonnementId} : aucun accès relié.`);

  const dejaPose = abonnement.cancel_at === secondes;
  const resiliePlusTot = abonnement.cancel_at_period_end || (abonnement.cancel_at !== null && abonnement.cancel_at < secondes);
  if (ARRETE.includes(abonnement.status) || dejaPose || resiliePlusTot) return { fin, pose: dejaPose };
  await s.subscriptions.update(
    abonnementId,
    { cancel_at: secondes, proration_behavior: "none" },
    { idempotencyKey: `lms-echeances-${abonnementId}-${secondes}` },
  );
  return { fin, pose: true };
}

// ---------- Alertes à l'administration ----------

// Adresse absolue d'une page du LMS, pour un e-mail.
export const adresseDuSite = (chemin: string) => new URL(chemin, urlApp()).toString();

// Message d'erreur court pour une alerte ou une activité (le détail complet reste dans le journal du serveur).
export const messageCourt = (erreur: unknown) => (erreur instanceof Error ? erreur.message : String(erreur)).replace(/\s+/g, " ").slice(0, 300);

// Alerte à l'adresse de contact des réglages (/admin/reglages), une seule fois par clé : la clé est réservée en base
// (AlerteEnvoyee) avant l'envoi, puis passée à Resend (clé d'idempotence). Un envoi refusé libère la clé (un prochain
// essai pourra réalerter) et lève ; une clé déjà prise ne renvoie rien (rend faux). Base injoignable : l'alerte part
// quand même (c'est souvent la panne à signaler), et la clé d'idempotence de Resend évite seule le doublon pendant 24 h.
// En développement sans clé Resend, l'e-mail s'écrit dans la console du serveur.
export async function alerterAdmin(cle: string, message: { sujet: string; html: string; texte: string }) {
  let reservee = true;
  try {
    await prisma.alerteEnvoyee.create({ data: { cle } });
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return false;
    reservee = false;
    console.error("[alerte] clé non réservée, envoi sans la base", cle, erreur);
  }
  try {
    const { contact } = await lireReglagesEnBase().catch((erreur: unknown) => {
      console.error("[alerte] réglages illisibles : adresse de contact par défaut", erreur);
      return reglagesParDefaut();
    });
    await envoyerEmail({ a: contact, ...message, cleIdempotence: cle });
    console.warn(`[alerte] ${cle} envoyée à ${contact} : ${message.sujet}`);
    return true;
  } catch (erreur) {
    if (reservee) await prisma.alerteEnvoyee.delete({ where: { cle } }).catch((e: unknown) => console.error("[alerte] réservation non libérée", cle, e));
    throw erreur;
  }
}

// Après un achat qui vient d'ouvrir des accès : les liens s'éteignent à la dernière place prise, mais un paiement
// commencé avant (page de paiement déjà ouverte, prélèvement différé, deux achats simultanés) peut encore arriver.
// Inscrits au-delà des places : l'élève garde son accès (il a payé) ; l'activité « offre.surreservation » le note sur sa
// fiche et l'équipe est prévenue, une fois par session (clé « surreservation/<session> »), pour décider : une place de
// plus, ou le remboursement. Rend vrai s'il y a surréservation.
export async function signalerSurreservation(session: Pick<SessionOffre, "id" | "offreId">, userId: string, nomOffre: string) {
  const etat = await lireEtatDesVentes(session.offreId);
  if (!etat || etat.placesMax === null || etat.inscrits <= etat.placesMax) return false;
  const { inscrits, placesMax: places } = etat;
  const surPlaces = `${inscrits} inscrits pour ${places} place${places > 1 ? "s" : ""}`;
  await prisma.activite.create({ data: { userId, type: "offre.surreservation", details: { offre: nomOffre, inscrits, places, session: session.id } } });
  const eleve = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  console.warn(`[offres] surréservation de l'offre ${session.offreId} : ${surPlaces} (session ${session.id})`);
  await alerterAdmin(
    `surreservation/${session.id}`,
    emailAlerteAdmin({
      sujet: `${nomOffre} a plus d’inscrits que de places`,
      resume: `Un paiement est arrivé alors que l’offre ${guillemets(nomOffre)} était déjà complète : ${surPlaces}. L’élève a reçu son accès.`,
      faits: [
        ["Offre", nomOffre],
        ["Inscrits", surPlaces],
        ["Élève", eleve ? `${eleve.name} (${eleve.email})` : userId],
        [session.id.startsWith("ch_") ? "Paiement Creem" : "Session Stripe", session.id],
      ],
      aFaire:
        "ajoutez une place dans la section Inscriptions de l’offre si vous gardez l’élève, ou remboursez-le (dans Stripe, ou Creem pour un paiement Creem) puis retirez son accès depuis sa fiche.",
      lien: { libelle: "Ouvrir l’offre", url: adresseDuSite(`/admin/offres/${session.offreId}`) },
    }),
  );
  return true;
}
