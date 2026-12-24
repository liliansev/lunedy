import { cleImageVisible, effacerImages } from "@/lib/commentaires";
import { prisma } from "@/lib/db";
import { r2Configure, urlSignee } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";
import { imageCommentaireSchema } from "@/lib/validations/commentaires-images";
import { origineAutorisee } from "@/lib/organisme/contexte";

// Une capture : redirection vers un lien signé de 10 minutes, redonné à chaque lecture (comme les dépôts d'atelier).
// La redirection se garde 5 minutes dans le navigateur, le temps que le lien signé reste valable.
export async function GET(_requete: Request, { params }: RouteContext<"/api/commentaires/images/[id]">) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return new Response("Connexion requise.", { status: 401 });
  const v = imageCommentaireSchema.safeParse(await params);
  if (!v.success) return new Response("Image introuvable.", { status: 404 });
  if (!r2Configure) return new Response("Image indisponible.", { status: 503 });
  const cle = await cleImageVisible(v.data.id, utilisateur);
  if (!cle) return new Response("Image introuvable.", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { location: await urlSignee(cle, 600), "cache-control": "private, max-age=300" },
  });
}

// « Retirer » une capture de l'aperçu, avant la publication : son auteur seulement, tant qu'elle n'est rattachée à rien.
export async function DELETE(requete: Request, { params }: RouteContext<"/api/commentaires/images/[id]">) {
  if (!origineAutorisee(requete.headers.get("origin"))) return Response.json({ ok: false, erreur: "Origine refusée." }, { status: 403 });
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return Response.json({ ok: false, erreur: "Votre session a expiré. Reconnectez-vous." }, { status: 401 });
  const v = imageCommentaireSchema.safeParse(await params);
  if (!v.success) return Response.json({ ok: false, erreur: "Image introuvable." }, { status: 404 });
  const image = await prisma.imageCommentaire.findFirst({
    where: { id: v.data.id, userId: utilisateur.id, commentaireId: null },
    select: { id: true, cle: true },
  });
  if (!image) return Response.json({ ok: false, erreur: "Cette capture est déjà publiée ou retirée." }, { status: 404 });
  await effacerImages([image]);
  return Response.json({ ok: true });
}
