import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ENTETE_CHEMIN } from "@/lib/apercu";
import { utilisateurReel } from "@/lib/session";

// Un formateur qui arrive sur l'accueil de l'espace élève (le lien du logo, un ancien lien de connexion qui mène à « / »)
// est renvoyé vers son espace (/formateur), un juré des épreuves de certification vers le sien (/jury). Depuis le
// 2026-12-11, la connexion passe d'abord par /connexion/arrivee (ARRIVEE, espaceDuRole de lib/session.ts), qui les y
// envoie directement. L'admin, lui, est renvoyé vers /admin par l'accueil même (app/(eleve)/page.tsx, qui lit la
// requête : « Espace élève » sans élève de test l'y garde). Le fichier garde son nom d'origine. Le reste de l'espace
// élève leur reste ouvert avec les droits d'un élève (« Mon compte », une formation dont ils ont l'accès). Rendu sous
// <Suspense> par app/(eleve)/layout.tsx : il lit la session.
export async function RedirectionFormateur() {
  const [utilisateur, entetes] = await Promise.all([utilisateurReel(), headers()]);
  if (entetes.get(ENTETE_CHEMIN) !== "/") return null;
  if (utilisateur?.role === "FORMATEUR") redirect("/formateur");
  if (utilisateur?.role === "JURY") redirect("/jury");
  return null;
}
