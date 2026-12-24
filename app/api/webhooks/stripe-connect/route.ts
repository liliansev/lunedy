import { NextResponse } from "next/server";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { avecOrganisme } from "@/lib/organisme/contexte";
import { modeMulti, organismeParCompteStripe } from "@/lib/organisme/registre";
import { traiterEvenementStripe } from "@/lib/webhook-stripe";

// Webhook Connect de la plateforme : un seul point d'entrée pour les comptes Stripe de tous les organismes, joignable
// sur n'importe quel hôte (proxy.ts le laisse passer). L'organisme se lit dans `account` de l'événement (compte relié,
// `services.stripe.compte`), jamais dans l'hôte ; l'événement est ensuite traité comme celui de l'organisme unique,
// dans son contexte. Compte inconnu (organisme supprimé, compte délié) : 200, rien n'est fait, Stripe n'insiste pas.
export async function POST(request: Request) {
  if (!modeMulti() || !env.STRIPE_CONNECT_WEBHOOK_SECRET) return NextResponse.json({ erreur: "stripe_non_configure" }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ erreur: "signature_absente" }, { status: 400 });

  let evenement: Stripe.Event;
  try {
    evenement = Stripe.webhooks.constructEvent(await request.text(), signature, env.STRIPE_CONNECT_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ erreur: "signature_invalide" }, { status: 400 });
  }
  const org = evenement.account ? organismeParCompteStripe(evenement.account) : null;
  if (!org) {
    console.warn(`[stripe-connect] événement ${evenement.id} (${evenement.type}) d'un compte inconnu : ${evenement.account ?? "aucun"}`);
    return NextResponse.json({ ignore: true, raison: "compte_inconnu" });
  }
  // Un organisme suspendu reçoit quand même ses événements (fins d'abonnement, paiements déjà faits)
  return avecOrganisme(org, () => traiterEvenementStripe(evenement));
}
