import { z } from "zod";
import { produireCertificat, reponseDocument } from "@/lib/qualiopi/documents";
import { exigerUtilisateur } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Certificat de réalisation (PDF, modèle du ministère du Travail) : l'administration, ou le stagiaire lui-même une fois
// sa formation terminée ou interrompue. Sans session : connexion ; l'inscription d'un autre : introuvable.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/inscriptions/[id]/certificat">) {
  const utilisateur = await exigerUtilisateur();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireCertificat(v.data.id, utilisateur));
}
