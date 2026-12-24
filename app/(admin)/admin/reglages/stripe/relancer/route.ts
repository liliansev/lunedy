import { NextResponse } from "next/server";
import { urlApp } from "@/lib/organisme/contexte";
import { lienInscriptionConnect } from "@/lib/organisme/stripe-connect";
import { exigerAdmin } from "@/lib/session";

// Retour de Stripe quand le lien d'inscription a expiré ou servi (refresh_url) : un nouveau lien, aussitôt suivi.
export async function GET() {
  const admin = await exigerAdmin();
  try {
    return NextResponse.redirect(await lienInscriptionConnect(admin.email), 303);
  } catch (erreur) {
    console.error("[stripe-connect] nouveau lien d'inscription impossible", erreur);
    return NextResponse.redirect(new URL("/admin/reglages?stripe=erreur#reglages-paiements", urlApp()), 303);
  }
}
