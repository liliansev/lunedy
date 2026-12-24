import "server-only";
import { env, googleActif } from "@/lib/env";
import { hoteDeLaRequete, organismeCourant } from "@/lib/organisme/contexte";
import { normaliserHote, type Organisme } from "@/lib/organisme/registre";

// Client OAuth Google d'un organisme (bouton « Continuer avec Google » de la connexion) : variables d'environnement pour
// l'organisme unique (lib/env.ts), `services.google` pour un organisme du registre. Sans client, la connexion reste le
// lien par e-mail seul.
export function googleDe(org: Organisme = organismeCourant()): { clientId: string; clientSecret: string } | null {
  if (!org.unique) return org.services.google ?? null;
  return googleActif ? { clientId: env.GOOGLE_CLIENT_ID as string, clientSecret: env.GOOGLE_CLIENT_SECRET as string } : null;
}

// Le bouton ne se montre que sur l'hôte principal de l'organisme : Google revient toujours à cette adresse
// (https://<hôte principal>/api/auth/callback/google), et le cookie de départ, posé sur l'hôte du clic, n'y serait pas
// lu depuis un autre hôte (connexion refusée au retour).
export function googleProposeIci(): boolean {
  const org = organismeCourant();
  const hote = hoteDeLaRequete();
  return googleDe(org) !== null && hote !== null && normaliserHote(hote) === org.hotePrincipal;
}
