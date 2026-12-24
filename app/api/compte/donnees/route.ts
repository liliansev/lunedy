import { donneesDeLEleve } from "@/lib/compte";
import { marque } from "@/lib/marque";
import { utilisateurCourant } from "@/lib/session";

// « Télécharger mes données » (Mon compte) : un fichier JSON de tout ce que l'espace garde sur l'élève.
export async function GET() {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return new Response("Connexion requise.", { status: 401 });
  const donnees = await donneesDeLEleve(utilisateur.id);
  const jour = donnees.exporteLe.toISOString().slice(0, 10);
  return new Response(JSON.stringify(donnees, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="mes-donnees-${marque.identifiant}-${jour}.json"`,
      "cache-control": "no-store",
    },
  });
}
