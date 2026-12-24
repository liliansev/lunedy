import { NextResponse } from "next/server";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";
import { traiterEvenementStripe } from "@/lib/webhook-stripe";

// Webhook de l'organisme unique (traitement : lib/webhook-stripe.ts). Un organisme du registre reçoit les événements de
// son compte relié par /api/webhooks/stripe-connect : ici, il n'a rien (404).
export async function POST(request: Request) {
  if (!organismeCourant().unique) return NextResponse.json({ erreur: "introuvable" }, { status: 404 });
  if (!env.STRIPE_WEBHOOK_SECRET || !env.STRIPE_LAB_PRODUCT_ID) {
    return NextResponse.json({ erreur: "stripe_non_configure" }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ erreur: "signature_absente" }, { status: 400 });

  let evenement: Stripe.Event;
  try {
    // La vérification de signature ne demande que le secret du webhook, pas de clé d'API.
    evenement = Stripe.webhooks.constructEvent(await request.text(), signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ erreur: "signature_invalide" }, { status: 400 });
  }
  return traiterEvenementStripe(evenement);
}
