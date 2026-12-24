import { unstable_rethrow } from "next/navigation";
import { destinationAchat, idFormuleSchema } from "@/lib/boutique";
import { utilisateurCourant } from "@/lib/session";
import { urlApp } from "@/lib/organisme/contexte";

// Redirection 303 qui ne se garde nulle part (elle peut porter l'adresse de l'élève). Un chemin interne se résout sur
// l'adresse publique du site (BETTER_AUTH_URL, comme le désabonnement) : derrière Caddy, l'adresse de la requête est
// celle du serveur Node. Sans référent (Referrer-Policy de cette route, next.config.ts) : Creem n'accepte qu'un site
// déclaré par boutique, et celui de la plateforme ne l'est pas.
function rediriger(destination: string | URL) {
  const cible = typeof destination === "string" && destination.startsWith("/") ? new URL(destination, urlApp()) : destination;
  return new Response(null, { status: 303, headers: { location: cible.toString(), "cache-control": "no-store" } });
}

// « Continuer vers le paiement » (vitrine d'une offre) : l'élève connecté part vers le lien de paiement Stripe de la
// formule choisie, son compte désigné (client_reference_id) et son adresse préremplie ; le webhook ouvre les accès de
// l'offre sur ce compte, puis Stripe le ramène sur /connexion/bienvenue. Une formule Creem mène à la vitrine de la
// boutique Creem (lib/creem.ts, vitrineCreem), où l'élève paie avec son adresse. Toutes les vérifications sont refaites ici
// (aperçu d'un admin, formule en vente, élève pas déjà inscrit ni déjà titulaire de tous les tags de l'offre, essai pas
// déjà pris, inscriptions ouvertes, places : lib/boutique.ts) : un refus le ramène sur la vitrine avec la raison. Sans
// session (cookie expiré : la protection des pages ne voit que sa présence), la connexion, qui revient ici ensuite. Une
// lecture en échec (base injoignable) ramène sur l'accueil, « Cette formule n'est pas disponible » : rien n'est parti.
export async function GET(_requete: Request, { params }: RouteContext<"/acheter/[formule]">) {
  const { formule } = await params;
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) {
      const connexion = new URL("/connexion", urlApp());
      connexion.searchParams.set("suite", `/acheter/${encodeURIComponent(formule)}`);
      return rediriger(connexion);
    }
    const id = idFormuleSchema.safeParse(formule);
    if (!id.success) return rediriger("/?achat=indisponible");
    return rediriger(await destinationAchat(utilisateur, id.data));
  } catch (erreur) {
    unstable_rethrow(erreur);
    console.error("[achat] départ vers le paiement impossible", formule, erreur);
    return rediriger("/?achat=indisponible");
  }
}
