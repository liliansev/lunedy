import { z } from "zod";
import { produireAttestation, reponseDocument } from "@/lib/qualiopi/documents";
import { exigerUtilisateur } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Attestation de fin de formation (PDF, article L6353-1 du Code du travail) : l'administration, ou le stagiaire lui-même
// une fois sa formation terminée. Sans session : connexion ; l'inscription d'un autre : introuvable.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/inscriptions/[id]/attestation">) {
  const utilisateur = await exigerUtilisateur();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireAttestation(v.data.id, utilisateur));
}
