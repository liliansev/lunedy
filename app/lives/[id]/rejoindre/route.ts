import { unstable_rethrow } from "next/navigation";
import { lienRejoindre, rejoindreLive, type RetourRejoindre } from "@/lib/evenements";
import { utilisateurCourant } from "@/lib/session";
import { idLiveSchema } from "@/lib/validations/espace-offre";
import { choixSalleSchema } from "@/lib/validations/salles";
import { urlApp } from "@/lib/organisme/contexte";

// Redirection 303 qui ne se garde nulle part : elle mène à la visio d'un élève précis, à un moment précis. Un chemin
// interne se résout sur l'adresse publique du site (BETTER_AUTH_URL, comme /acheter) : derrière Caddy, l'adresse de la
// requête est celle du serveur Node.
function rediriger(destination: string | URL) {
  const cible = typeof destination === "string" && destination.startsWith("/") ? new URL(destination, urlApp()) : destination;
  return new Response(null, { status: 303, headers: { location: cible.toString(), "cache-control": "no-store" } });
}

// Un préchargement (navigateur, routeur de Next) n'est pas un clic : il ne note rien et ne mène nulle part.
function estUnPrechargement(requete: Request) {
  const but = `${requete.headers.get("sec-purpose") ?? ""} ${requete.headers.get("purpose") ?? ""}`.toLowerCase();
  return but.includes("prefetch") || requete.headers.has("next-router-prefetch");
}

// Retour sur la page des lives avec la raison (?rejoindre=…) et le live, à son ancre (fini, il est sous « Rediffusions »).
function retourLives(raison: RetourRejoindre, live: string) {
  const retour = new URLSearchParams({ ...(raison === "termine" ? { vue: "passes" } : {}), rejoindre: raison, live });
  return rediriger(`/evenements?${retour.toString()}#evenement-${live}`);
}

// « Rejoindre le live » (page des lives, menu du calendrier, bande de l'accueil, espace d'un tag) : mêmes règles que la
// page des lives (lib/evenements.ts : live visible par les tags de l'élève, lien ouvert de 15 min avant le début à
// 30 min après la fin). L'élève y est noté présent (PresenceLive, sans remplacer une présence cochée par l'admin), puis
// part vers la visio. Sinon, retour sur la page des lives avec la raison (?rejoindre=…), lue par la page. Sans session
// (cookie expiré : la protection des pages ne voit que sa présence), la connexion, qui revient ici ensuite.
// Présence falsifiable : un autre site pourrait faire ouvrir ce lien à l'élève (lien, image, fenêtre) et le noter
// présent à son insu. Une requête venue d'un autre site (Sec-Fetch-Site: cross-site) ne note rien : la page des lives
// propose « Rejoindre le live » (?rejoindre=confirmer), dont le clic revient ici depuis le site lui-même. Une lecture en
// échec ramène aussi sur la page des lives (?rejoindre=erreur), sans rien noter.
export async function GET(requete: Request, { params }: RouteContext<"/lives/[id]/rejoindre">) {
  const { id } = await params;
  if (estUnPrechargement(requete)) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  const v = idLiveSchema.safeParse(id);
  const salle = choixSalleSchema.parse(new URL(requete.url).searchParams.get("salle"));
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) {
      const connexion = new URL("/connexion", urlApp());
      connexion.searchParams.set("suite", lienRejoindre(id, salle ?? undefined));
      return rediriger(connexion);
    }
    if (!v.success) return rediriger("/evenements?rejoindre=reserve");
    if (requete.headers.get("sec-fetch-site") === "cross-site") return retourLives("confirmer", v.data);
    const issue = await rejoindreLive(utilisateur, v.data, salle);
    if (issue.ok) return rediriger(new URL(issue.lien));
    // Un live réservé à d'autres n'est pas dans la liste de l'élève : pas d'ancre.
    if (issue.raison === "reserve") return rediriger("/evenements?rejoindre=reserve");
    return retourLives(issue.raison, v.data);
  } catch (erreur) {
    unstable_rethrow(erreur);
    console.error("[lives] rejoindre impossible", id, erreur);
    return v.success ? retourLives("erreur", v.data) : rediriger("/evenements?rejoindre=erreur");
  }
}
