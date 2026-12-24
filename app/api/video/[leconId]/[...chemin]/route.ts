import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { peutSuivreLecon } from "@/lib/formation";
import { cleR2, lireTexte, r2Configure, urlSignee } from "@/lib/r2";
import { lienHlsVimeo, vignetteVimeo } from "@/lib/vimeo";

// Sert les playlists HLS d'une leçon : vérifie l'accès, puis remplace chaque segment par une URL R2 signée
// valable deux heures. Aucune vidéo n'est lisible sans accès à la formation. Une leçon reliée à Vimeo renvoie la
// playlist maîtresse vers le lien HLS de Vimeo (valable 24 h, ses playlists et segments se lisent chez Vimeo) ; la
// copie R2 ne sert plus que de repli. `vignette` : l'image d'avant lecture d'une leçon reliée à Vimeo (redirection vers
// l'image de Vimeo, gardée une heure par le navigateur) ; 404 sinon, et le lecteur garde son affiche.
const CHEMIN_AUTORISE = /^(master\.m3u8|[a-z0-9]+\/index\.m3u8|vignette)$/;

export async function GET(request: Request, { params }: { params: Promise<{ leconId: string; chemin: string[] }> }) {
  const { leconId, chemin } = await params;
  const fichier = chemin.join("/");
  if (!CHEMIN_AUTORISE.test(fichier)) return new NextResponse("Introuvable", { status: 404 });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new NextResponse("Non connecté", { status: 401 });
  const role = session.user.role === "ADMIN" ? "ADMIN" : "ELEVE";
  const lecon = await peutSuivreLecon({ id: session.user.id, role }, leconId);
  if (!lecon?.videoCle && !lecon?.vimeoId) return new NextResponse("Introuvable", { status: 404 });

  if (fichier === "vignette") {
    const image = lecon.vimeoId ? await vignetteVimeo(lecon.vimeoId) : null;
    if (!image) return new NextResponse("Introuvable", { status: 404, headers: { "cache-control": "private, max-age=600" } });
    return NextResponse.redirect(image, { status: 302, headers: { "cache-control": "private, max-age=3600" } });
  }

  if (lecon.vimeoId && fichier === "master.m3u8") {
    const lien = await lienHlsVimeo(lecon.vimeoId);
    if (lien) return NextResponse.redirect(lien, { status: 302, headers: { "cache-control": "private, no-store" } });
  }
  if (!lecon.videoCle) return new NextResponse("Vidéo indisponible", { status: 503 });
  if (!r2Configure) return new NextResponse("Vidéo indisponible", { status: 503 });

  const texte = await lireTexte(cleR2(`${lecon.videoCle}/${fichier}`));
  if (texte === null) return new NextResponse("Introuvable", { status: 404 });

  let corps = texte;
  const dossier = fichier.includes("/") ? fichier.slice(0, fichier.lastIndexOf("/")) : null;
  if (dossier) {
    // Playlist d'une qualité : chaque ligne qui n'est pas une directive est un segment à signer
    const lignes = await Promise.all(
      texte.split("\n").map((ligne) =>
        ligne && !ligne.startsWith("#") ? urlSignee(cleR2(`${lecon.videoCle}/${dossier}/${ligne.trim()}`)) : ligne,
      ),
    );
    corps = lignes.join("\n");
  }

  return new NextResponse(corps, {
    headers: { "content-type": "application/vnd.apple.mpegurl", "cache-control": "private, no-store" },
  });
}
