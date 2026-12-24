import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { signatureCreemValide } from "@/lib/creem";
import { organismeCourant } from "@/lib/organisme/contexte";
import { lireEvenementCreem, traiterEvenementCreem } from "@/lib/webhook-creem";

// Webhook Creem de l'organisme unique (traitement : lib/webhook-creem.ts). À déclarer dans Creem (Développeurs,
// Webhooks) sur https://cours.exemple.fr/api/webhooks/creem, en mode réel (secret dans CREEM_WEBHOOK_SECRET) et en
// mode test (CREEM_WEBHOOK_SECRET_TEST, achats d'essai des offres de test). Signé par l'un ou l'autre ; sans secret : 503.
export async function POST(request: Request) {
  if (!organismeCourant().unique) return NextResponse.json({ erreur: "introuvable" }, { status: 404 });
  if (!env.CREEM_WEBHOOK_SECRET && !env.CREEM_WEBHOOK_SECRET_TEST) return NextResponse.json({ erreur: "creem_non_configure" }, { status: 503 });
  const corps = await request.text();
  const signature = request.headers.get("creem-signature");
  const reel = env.CREEM_WEBHOOK_SECRET ? signatureCreemValide(corps, signature, env.CREEM_WEBHOOK_SECRET) : false;
  const test = !reel && env.CREEM_WEBHOOK_SECRET_TEST ? signatureCreemValide(corps, signature, env.CREEM_WEBHOOK_SECRET_TEST) : false;
  if (!reel && !test) return NextResponse.json({ erreur: "signature_invalide" }, { status: 400 });
  const evenement = lireEvenementCreem(corps);
  if (!evenement) return NextResponse.json({ erreur: "evenement_illisible" }, { status: 400 });
  return traiterEvenementCreem(evenement, test);
}
