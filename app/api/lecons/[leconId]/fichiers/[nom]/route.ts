import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { peutSuivreLecon } from "@/lib/formation";
import { cleR2, r2Configure, urlSignee, urlTelechargement } from "@/lib/r2";

// Fichiers joints au texte d'une leçon (images, modèles de scénario, PDF), rangés sur R2 sous lecons/<leçon>/<nom>.
// Même règle que la vidéo : seul un élève qui peut suivre la leçon (ou l'administration) obtient un lien signé.
const NOM_AUTORISE = /^[a-z0-9][a-z0-9._-]{0,150}$/i;
const IMAGES = new Set(["png", "jpg", "jpeg", "gif", "webp"]);

export async function GET(request: Request, { params }: { params: Promise<{ leconId: string; nom: string }> }) {
  const { leconId, nom } = await params;
  if (!NOM_AUTORISE.test(nom)) return new NextResponse("Introuvable", { status: 404 });
  if (!r2Configure) return new NextResponse("Fichier indisponible", { status: 503 });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new NextResponse("Non connecté", { status: 401 });
  const role = session.user.role === "ADMIN" ? "ADMIN" : "ELEVE";
  if (!(await peutSuivreLecon({ id: session.user.id, role }, leconId))) return new NextResponse("Introuvable", { status: 404 });

  const cle = cleR2(`lecons/${leconId}/${nom}`);
  // Une image s'affiche dans le texte ; tout autre fichier se télécharge sous son nom.
  const url = IMAGES.has(nom.split(".").pop()?.toLowerCase() ?? "") ? await urlSignee(cle, 3600) : await urlTelechargement(cle, nom);
  return NextResponse.redirect(url, { status: 302, headers: { "cache-control": "private, no-store" } });
}
