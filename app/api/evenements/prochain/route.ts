import { connection } from "next/server";
import { liveDuMenu } from "@/lib/liens";
import { utilisateurCourant } from "@/lib/session";

const SANS_CACHE = { "Cache-Control": "private, no-store" };

// Pastille « en direct » de Lives (components/liens-navigation.tsx) : le prochain live que l'élève voit, en cours ou à
// venir dans les 24 h, et l'heure de la lecture. Relu par l'onglet visible toutes les 5 minutes et à la fin du live
// connu, d'où une réponse courte et sans cache.
export async function GET() {
  // À la demande seulement : jamais exécutée pendant la construction
  await connection();
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) return Response.json({ erreur: "Connexion requise." }, { status: 401, headers: SANS_CACHE });
    const { live, lu } = await liveDuMenu(utilisateur);
    return Response.json({ live, lu }, { headers: SANS_CACHE });
  } catch (erreur) {
    console.error("[navigation] prochain live non lu", erreur);
    return Response.json({ erreur: "Prochain live indisponible." }, { status: 500, headers: SANS_CACHE });
  }
}
