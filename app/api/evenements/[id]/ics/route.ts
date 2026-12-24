import { evenementVisible } from "@/lib/evenements";
import { calendrierIcs } from "@/lib/ics";
import { marque } from "@/lib/marque";
import { utilisateurCourant } from "@/lib/session";
import { urlApp } from "@/lib/organisme/contexte";

// Un événement en fichier .ics (Apple Calendrier, Thunderbird…), pour un élève qui le voit.
export async function GET(_requete: Request, { params }: RouteContext<"/api/evenements/[id]/ics">) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return new Response("Connexion requise.", { status: 401 });
  const { id } = await params;
  const evenement = await evenementVisible(utilisateur, id);
  if (!evenement) return new Response("Événement introuvable.", { status: 404 });
  const url = new URL("/evenements", urlApp()).toString();
  return new Response(calendrierIcs([{ ...evenement, url }], { nom: marque.nomCourt }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${marque.identifiant}-${evenement.id}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
