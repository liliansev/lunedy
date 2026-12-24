import { unstable_rethrow } from "next/navigation";
import { fonctionActive } from "@/lib/fonctions";
import { urlApp } from "@/lib/organisme/contexte";
import { rejoindreCreneau } from "@/lib/qualiopi/salles";
import { utilisateurCourant } from "@/lib/session";
import { choixSalleSchema } from "@/lib/validations/salles";

const rediriger = (destination: string | URL) =>
  new Response(null, {
    status: 303,
    headers: { location: new URL(destination, urlApp()).toString(), "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });

// « Rejoindre » d'un créneau (étape Émargement du parcours) : mène le stagiaire à sa salle de réunion, de 15 minutes avant
// le début à 30 minutes après la fin. Hors de cette fenêtre, salle qui n'est pas la sienne ou lien venu d'un autre site :
// retour sur la page du créneau, qui dit quand il ouvre et propose ses salles. Un préchargement ne note rien.
export async function GET(requete: Request, { params }: RouteContext<"/parcours/[inscriptionId]/emargement/[creneauId]/rejoindre">) {
  const { inscriptionId, creneauId } = await params;
  const but = `${requete.headers.get("sec-purpose") ?? ""} ${requete.headers.get("purpose") ?? ""}`.toLowerCase();
  if (but.includes("prefetch") || requete.headers.has("next-router-prefetch"))
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  const page = `/parcours/${encodeURIComponent(inscriptionId)}/emargement/${encodeURIComponent(creneauId)}`;
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) return rediriger(`/connexion?suite=${encodeURIComponent(page)}`);
    if (!(await fonctionActive("qualiopi")) || requete.headers.get("sec-fetch-site") === "cross-site") return rediriger(page);
    const salle = choixSalleSchema.parse(new URL(requete.url).searchParams.get("salle"));
    const issue = await rejoindreCreneau({ userId: utilisateur.id, inscriptionId, creneauId, salle });
    return rediriger(issue.ok ? issue.url : page);
  } catch (erreur) {
    unstable_rethrow(erreur);
    console.error("[parcours] rejoindre impossible", creneauId, erreur);
    return rediriger(page);
  }
}
