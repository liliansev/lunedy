import { redirect } from "next/navigation";
import { espaceDuRole, utilisateurReel } from "@/lib/session";

// Arrivée après la connexion : suite du lien de connexion et de Google quand aucune page n'a été demandée (ARRIVEE,
// lib/validations/connexion.ts). Chacun va à son espace (espaceDuRole) : l'admin à l'Accueil de l'administration, le
// formateur à /formateur, le juré à /jury, l'élève à l'accueil. Décidé ici, avant toute page : par « / », l'accueil
// élève s'afficherait un instant avant le renvoi (que app/(eleve)/page.tsx et
// components/formateur/redirection-formateur.tsx font quand même, pour qui ouvre le site déjà connecté). Sans session
// (adresse ouverte à la main), la connexion.
export async function GET() {
  const utilisateur = await utilisateurReel();
  redirect(utilisateur ? espaceDuRole(utilisateur.role) : "/connexion");
}
