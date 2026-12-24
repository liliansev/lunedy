import "server-only";
import { organismeCourant, urlApp } from "@/lib/organisme/contexte";
import { ecrireServices } from "@/lib/organisme/registre";
import { plateforme } from "@/lib/stripe";

// Stripe Connect : chaque organisme du registre relie son propre compte Stripe depuis /admin/reglages. Le compte est
// créé par la plateforme, contrôlé par l'organisme (tableau de bord Stripe complet, frais et litiges à sa charge,
// informations demandées par Stripe), puis complété sur la page d'inscription de Stripe. L'organisme unique garde
// STRIPE_SECRET_KEY : rien de tout cela ne le concerne.

export type EtatConnect =
  | { etat: "sans_objet" }
  | { etat: "indisponible" }
  | { etat: "non_relie" }
  | { etat: "a_completer" | "en_verification" | "actif"; compte: string; nom: string | null }
  | { etat: "erreur"; compte: string };

export async function etatConnect(): Promise<EtatConnect> {
  const org = organismeCourant();
  if (org.unique) return { etat: "sans_objet" };
  if (!plateforme) return { etat: "indisponible" };
  const compte = org.services.stripe?.compte;
  if (!compte) return { etat: "non_relie" };
  try {
    const c = await plateforme.accounts.retrieve(compte);
    const nom = c.business_profile?.name ?? c.settings?.dashboard?.display_name ?? null;
    if (c.charges_enabled) return { etat: "actif", compte, nom };
    return { etat: c.details_submitted ? "en_verification" : "a_completer", compte, nom };
  } catch (erreur) {
    console.error(`[stripe-connect] compte ${compte} illisible`, erreur);
    return { etat: "erreur", compte };
  }
}

// Adresse de la page d'inscription Stripe du compte de l'organisme, créé au premier passage (puis gardé : relancer
// reprend l'inscription au même compte). `email` : celui de l'administrateur, prérempli chez Stripe.
// Refus de Stripe tant que la plateforme n'a pas activé Connect dans son tableau de bord
export const connectNonActive = (erreur: unknown) => erreur instanceof Error && /signed up for Connect/i.test(erreur.message);

export async function lienInscriptionConnect(email: string): Promise<string> {
  const org = organismeCourant();
  if (org.unique) throw new Error("[stripe-connect] l'organisme unique n'utilise pas Connect");
  if (!plateforme) throw new Error("[stripe-connect] STRIPE_PLATEFORME_SECRET_KEY absente");
  let compte = org.services.stripe?.compte;
  if (!compte) {
    const cree = await plateforme.accounts.create(
      {
        country: "FR",
        email,
        business_profile: { name: org.nom },
        controller: { stripe_dashboard: { type: "full" }, fees: { payer: "account" }, losses: { payments: "stripe" }, requirement_collection: "stripe" },
        metadata: { lms_organisme: org.id, lms_slug: org.slug },
      },
      // Deux clics rapprochés ne créent qu'un compte
      { idempotencyKey: `connect-compte-${org.id}` },
    );
    compte = cree.id;
    await ecrireServices(org.id, { stripe: { compte } });
    console.info(`[stripe-connect] compte ${compte} créé pour ${org.slug}`);
  }
  const lien = await plateforme.accountLinks.create({
    account: compte,
    type: "account_onboarding",
    refresh_url: `${urlApp()}/admin/reglages/stripe/relancer`,
    return_url: `${urlApp()}/admin/reglages?stripe=retour#reglages-paiements`,
  });
  return lien.url;
}
