import { nomDuFichier } from "@/lib/atelier";
import { prisma } from "@/lib/db";
import { urlTelechargement } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";

// Fichier d'un dépôt : l'élève qui l'a déposé ou l'administration, par un lien signé de 10 minutes.
export async function GET(_requete: Request, { params }: RouteContext<"/api/ateliers/depots/[id]/fichier">) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return new Response("Connexion requise.", { status: 401 });
  const { id } = await params;
  const depot = await prisma.depotAtelier.findUnique({ where: { id }, select: { userId: true, fichier: true } });
  if (!depot?.fichier || (depot.userId !== utilisateur.id && utilisateur.role !== "ADMIN")) return new Response("Fichier introuvable.", { status: 404 });
  return Response.redirect(await urlTelechargement(depot.fichier, nomDuFichier(depot.fichier)), 302);
}
