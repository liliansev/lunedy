"use server";

import { redirect } from "next/navigation";
import { connectNonActive, lienInscriptionConnect } from "@/lib/organisme/stripe-connect";
import { exigerAdmin } from "@/lib/session";

// « Relier mon compte Stripe » (section Paiements) : création du compte relié au premier passage, puis la page
// d'inscription de Stripe. Rend l'erreur à montrer ; sinon, redirige (hors du try : redirect lève).
export async function relierStripeAction(): Promise<{ erreur: string }> {
  const admin = await exigerAdmin();
  let url: string;
  try {
    url = await lienInscriptionConnect(admin.email);
  } catch (erreur) {
    console.error("[stripe-connect] lien d'inscription impossible", erreur);
    if (connectNonActive(erreur)) return { erreur: "La liaison à Stripe n’est pas encore ouverte sur cet espace. Réessayez plus tard." };
    return { erreur: "Stripe ne répond pas pour le moment. Réessayez dans un instant." };
  }
  redirect(url);
}
