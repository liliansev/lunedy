import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { organismeCourant, urlApp } from "@/lib/organisme/contexte";

// Creem (creem.io), Merchant of Record qui encaisse les offres depuis le 2026-12-05. Creem vend en son nom, collecte et
// reverse la TVA ; les prix des formules sont TTC (tax_mode « inclusive »). Le Lab et les formules Stripe déjà en vente
// restent sur Stripe. Chez Creem, un produit porte un seul prix et sa périodicité : une formule du LMS = un produit
// Creem, retrouvé par sa clé `external_id` (« lms-formule-<id> »), ce qui rend chaque écriture rejouable sans doublon.
// « Éteindre le lien » d'une formule, c'est archiver son produit ; le rallumer, le remettre actif. Réservé à
// l'organisme unique : un organisme du registre vend par son propre compte Stripe relié.

// Retour d'un paiement Creem : la page de bienvenue (lib/offres.ts, PAGE_APRES_PAIEMENT), que Creem complète par
// ?checkout_id=ch_… ; la page le lit comme la session de paiement.
export function retourApresPaiementCreem() {
  return new URL("/connexion/bienvenue", urlApp()).toString();
}

export class ErreurCreem extends Error {
  constructor(
    message: string,
    readonly statut: number,
    readonly code: string | null,
  ) {
    super(message);
  }
}

// `test` : offre de test (Offre.creemTest), vendue par la clé du mode test (CREEM_API_KEY_TEST). Le mode réel et le mode
// test de Creem sont deux espaces séparés (produits, clés, webhooks) : une formule vit toujours dans celui de son offre.
export function creemActif(test = false): boolean {
  return Boolean(cleCreem(test)) && organismeCourant().unique;
}

// Le mode test est disponible : l'admin peut marquer une offre « de test ».
export const creemTestDisponible = () => creemActif(true);

// Vitrine publique de la boutique Creem (CREEM_VITRINE_URL). Creem n'accepte qu'un site déclaré par boutique : quand ce
// site n'est pas la plateforme, l'achat d'une formule mène à cette page, hébergée par Creem, qui liste les produits
// actifs. L'accès s'ouvre ensuite par le webhook, retrouvé par le produit et l'adresse saisie au paiement
// (lib/webhook-creem.ts). Sans vitrine, la plateforme crée elle-même la session de paiement.

export function vitrineCreem(): string | null {
  return env.CREEM_VITRINE_URL ?? null;
}

const cleCreem = (test: boolean) => (test ? env.CREEM_API_KEY_TEST : env.CREEM_API_KEY);

// Une clé de test ne parle qu'à test-api.creem.io (documentation Creem, « Test Mode »).
const baseApi = (cle: string) => (cle.startsWith("creem_test_") ? "https://test-api.creem.io" : "https://api.creem.io");

async function appel<T>(test: boolean, chemin: string, init: { method?: "GET" | "POST"; corps?: unknown } = {}): Promise<T> {
  const cle = cleCreem(test);
  if (!cle) throw new ErreurCreem(`Aucune clé Creem (${test ? "CREEM_API_KEY_TEST" : "CREEM_API_KEY"}).`, 0, "sans_cle");
  const reponse = await fetch(`${baseApi(cle)}${chemin}`, {
    method: init.method ?? "GET",
    headers: { "x-api-key": cle, accept: "application/json", ...(init.corps ? { "content-type": "application/json" } : {}) },
    body: init.corps ? JSON.stringify(init.corps) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const texte = await reponse.text();
  let json: unknown = null;
  try {
    json = texte ? JSON.parse(texte) : null;
  } catch {
    json = null;
  }
  if (!reponse.ok) {
    const corps = (json ?? {}) as { message?: unknown; code?: unknown; error?: unknown };
    const message = Array.isArray(corps.message) ? corps.message.join(", ") : String(corps.message ?? corps.error ?? texte.slice(0, 300));
    throw new ErreurCreem(`Creem ${reponse.status} sur ${chemin} : ${message}`, reponse.status, typeof corps.code === "string" ? corps.code : null);
  }
  return json as T;
}

// Panne passagère (réseau, 5xx, limite de débit) : un nouvel essai a des chances de passer.
export function creemIndisponible(erreur: unknown) {
  if (erreur instanceof ErreurCreem) return erreur.statut === 429 || erreur.statut >= 500;
  return erreur instanceof Error && (erreur.name === "TimeoutError" || erreur.name === "AbortError" || erreur.message.includes("fetch failed"));
}

export type ProduitCreem = { id: string; status: "active" | "archived"; product_url?: string | null; price: number; billing_type: string };

export const cleProduitFormule = (formuleId: string) => `lms-formule-${formuleId}`;

export type ProduitFormule = {
  formuleId: string;
  offreId: string;
  nom: string;
  description: string;
  prixCentimes: number;
  mode: "UNIQUE" | "MENSUEL" | "ANNUEL";
  essaiJours: number | null;
  actif: boolean;
  retour: string;
  test: boolean;
};

// Crée le produit de la formule, ou le met à jour (même clé). tax_category ne change plus après la création : les
// formations sont des services numériques.
export function ecrireProduitFormule(p: ProduitFormule) {
  return appel<ProduitCreem>(p.test, "/v1/products", {
    method: "POST",
    corps: {
      external_id: cleProduitFormule(p.formuleId),
      name: p.nom,
      description: p.description,
      price: p.prixCentimes,
      currency: "EUR",
      billing_type: p.mode === "UNIQUE" ? "onetime" : "recurring",
      ...(p.mode === "UNIQUE" ? {} : { billing_period: p.mode === "MENSUEL" ? "every-month" : "every-year" }),
      ...(p.essaiJours ? { trial_period_days: p.essaiJours } : {}),
      tax_mode: "inclusive",
      tax_category: "digital-goods-service",
      default_success_url: p.retour,
      metadata: { lms_offre_id: p.offreId, lms_formule_id: p.formuleId },
      status: p.actif ? "active" : "archived",
    },
  });
}

// Allume ou éteint le produit d'une formule existante (seul `status` change).
export function reglerStatutProduit(formuleId: string, actif: boolean, test: boolean) {
  return appel<ProduitCreem>(test, "/v1/products", {
    method: "POST",
    corps: { external_id: cleProduitFormule(formuleId), status: actif ? "active" : "archived" },
  });
}

export function lireProduit(id: string, test: boolean) {
  return appel<ProduitCreem>(test, `/v1/products/${encodeURIComponent(id)}`);
}

// Renomme le produit d'une formule (offre renommée) : page de paiement et reçus suivent.
export function renommerProduitFormule(formuleId: string, nom: string, test: boolean) {
  return appel<ProduitCreem>(test, "/v1/products", { method: "POST", corps: { external_id: cleProduitFormule(formuleId), name: nom } });
}

// Session de paiement d'un élève connecté (/acheter/<formule>) : son adresse préremplie, son compte et la formule dans
// les métadonnées (recopiées sur l'abonnement), retour sur la page de bienvenue, que Creem complète par ?checkout_id=….
// Sans vitrine réglée (vitrineCreem), et toujours pour une offre de test.
export function creerPaiement(input: { produitId: string; formuleId: string; offreId: string; userId: string; email: string; retour: string; test: boolean }) {
  return appel<{ id: string; checkout_url: string }>(input.test, "/v1/checkouts", {
    method: "POST",
    corps: {
      product_id: input.produitId,
      request_id: `lms-${input.formuleId}-${input.userId}-${Date.now()}`,
      customer: { email: input.email },
      success_url: input.retour,
      metadata: { lms_offre_id: input.offreId, lms_formule_id: input.formuleId, lms_user_id: input.userId },
    },
  });
}

// ---------- Achats de l'élève (section « Factures » de Mon compte, 2026-12-10) ----------

// Paiement terminé, relu chez Creem (GET /v1/checkouts) : la commande (montants en centimes, TVA comprise) et le client
// Creem, rendu développé ou par son seul identifiant selon les réponses. Creem ne rend ni facture ni lien de facture par
// l'API : la facture se télécharge dans son espace client.
export type PaiementCreem = {
  id: string;
  customer?: string | { id: string; email?: string | null } | null;
  order?: {
    id?: string | null;
    amount?: number | null;
    amount_paid?: number | null;
    sub_total?: number | null;
    tax_amount?: number | null;
    currency?: string | null;
    status?: string | null;
    created_at?: string | null;
  } | null;
};

export function lirePaiement(checkoutId: string, test: boolean) {
  return appel<PaiementCreem>(test, `/v1/checkouts?checkout_id=${encodeURIComponent(checkoutId)}`);
}

export const clientDuPaiement = (p: PaiementCreem) => (typeof p.customer === "string" ? p.customer : (p.customer?.id ?? null));

// Lien de connexion directe à l'espace client de Creem pour ce client (POST /v1/customers/billing, documentation Creem,
// « Customer Portal ») : factures (l'élève y ajoute le nom et l'adresse de sa société au téléchargement), carte,
// abonnement. Lien à usage court : créé au clic, jamais gardé ni affiché.
export async function lienEspaceClient(clientId: string, test: boolean) {
  const r = await appel<{ customer_portal_link?: string | null }>(test, "/v1/customers/billing", { method: "POST", corps: { customer_id: clientId } });
  const lien = r.customer_portal_link ? new URL(r.customer_portal_link) : null;
  // Seulement vers Creem : le lien sert de cible à une redirection
  if (!lien || lien.protocol !== "https:" || !/(^|\.)creem\.io$/.test(lien.hostname))
    throw new ErreurCreem("Lien d’espace client Creem absent ou inattendu.", 0, "lien_absent");
  return lien.toString();
}

// Signature d'un événement : HMAC-SHA256 du corps brut avec le secret du webhook, en hexadécimal (en-tête
// creem-signature), comparée à temps constant.
export function signatureCreemValide(corps: string, signature: string | null, secret: string) {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const attendue = createHmac("sha256", secret).update(corps).digest();
  return timingSafeEqual(attendue, Buffer.from(signature, "hex"));
}
