import { editerAttestation } from "@/lib/attestations";
import { origineAutorisee } from "@/lib/organisme/contexte";
import { apercuDemande, utilisateurReel } from "@/lib/session";
import { demandeAttestationSchema } from "@/lib/validations/attestations";

const texte = (message: string, status: number) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

// Attestation d'inscription ou de fin de formation (PDF) éditée par l'élève depuis l'onglet Attestations de Mon compte,
// à l'entreprise et à l'adresse de son profil (« Mon compte »). POST seulement, depuis l'application (en-tête Origin) :
// une édition enregistre l'attestation et la note sur la fiche. En aperçu, la page le dit (`apercu`) : l'admin réel,
// avec un aperçu en cours, reçoit l'attestation du compte d'aperçu (groupe ou miroir de l'élève), marquée « aperçu »,
// sans numéro ni enregistrement. Un élève qui envoie `apercu` est refusé.
export async function POST(request: Request) {
  if (!origineAutorisee(request.headers.get("origin"))) return texte("Requête refusée.", 403);
  const reel = await utilisateurReel();
  if (!reel) return texte("Connexion requise.", 401);
  const corps = await request.json().catch(() => null);
  const v = demandeAttestationSchema.safeParse(corps);
  if (!v.success) return texte(v.error.issues[0]?.message ?? "Demande invalide.", 400);
  const { formationId, type, apercu } = v.data;
  let pour = { id: reel.id, nom: reel.nom };
  if (apercu) {
    const enCours = reel.role === "ADMIN" ? await apercuDemande() : null;
    if (!enCours) return texte("L’aperçu est terminé. Rechargez la page.", 409);
    pour = { id: enCours.compte.id, nom: enCours.compte.nom };
  }
  const edition = await editerAttestation({ userId: pour.id, nom: pour.nom, formationId, type, apercu: Boolean(apercu) });
  if (!edition.ok) return texte(edition.message, edition.statut);
  return new Response(new Uint8Array(edition.buffer), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${edition.fichier}"`, "cache-control": "no-store" },
  });
}
