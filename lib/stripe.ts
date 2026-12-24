import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";

// Client Stripe de l'organisme courant, ou null sans clé : le webhook fonctionne sans. En dépendent la recherche d'un
// accès Lab par e-mail (lecture des clients) et la vente depuis l'admin (écriture des produits, prix et liens de
// paiement, lib/offres.ts). - Organisme unique : STRIPE_SECRET_KEY, comme avant. - Organisme du registre : son propre
// compte Stripe relié par Connect (`services.stripe.compte`), appelé avec la clé de la plateforme
// (STRIPE_PLATEFORME_SECRET_KEY) et l'en-tête Stripe-Account ; produits, liens de paiement, abonnements et factures
// vivent sur son compte.
const clientUnique = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
export const plateforme = env.STRIPE_PLATEFORME_SECRET_KEY ? new Stripe(env.STRIPE_PLATEFORME_SECRET_KEY) : null;

const g = globalThis as unknown as { __stripeComptes?: Map<string, Stripe> };
const parCompte = (g.__stripeComptes ??= new Map());

export function compteStripeOrganisme(): string | null {
  const org = organismeCourant();
  return org.unique ? null : (org.services.stripe?.compte ?? null);
}

export function clientStripe(): Stripe | null {
  if (organismeCourant().unique) return clientUnique;
  const compte = compteStripeOrganisme();
  if (!compte || !env.STRIPE_PLATEFORME_SECRET_KEY) return null;
  let client = parCompte.get(compte);
  if (!client) parCompte.set(compte, (client = new Stripe(env.STRIPE_PLATEFORME_SECRET_KEY, { stripeAccount: compte })));
  return client;
}
