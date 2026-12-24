import { attestationEnregistree } from "@/lib/attestations";
import { normaliserCode } from "@/lib/attestations/contenu";
import { utilisateurReel } from "@/lib/session";

const texte = (message: string, status: number) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

// Attestation déjà éditée, téléchargée telle quelle depuis l'onglet « Attestations » de Mon compte (2026-12-11) : même
// numéro, même date, même contenu, même si l'élève n'a plus accès à la formation. Lecture seule, pour son titulaire
// seulement (jamais en aperçu : le compte d'aperçu n'a pas d'attestation enregistrée).
export async function GET(_request: Request, { params }: RouteContext<"/api/compte/attestations/[code]">) {
  const reel = await utilisateurReel();
  if (!reel) return texte("Connexion requise.", 401);
  const code = normaliserCode((await params).code);
  if (!code) return texte("Attestation introuvable.", 404);
  const edition = await attestationEnregistree(reel.id, code);
  if (!edition.ok) return texte(edition.message, edition.statut);
  return new Response(new Uint8Array(edition.buffer), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${edition.fichier}"`, "cache-control": "no-store" },
  });
}
