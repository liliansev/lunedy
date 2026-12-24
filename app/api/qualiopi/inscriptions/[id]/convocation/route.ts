import { z } from "zod";
import { produireConvocation, reponseDocument } from "@/lib/qualiopi/documents";
import { exigerUtilisateur } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Convocation à la session (PDF) : l'administration, ou le stagiaire lui-même. Sans session : connexion ; l'inscription
// d'un autre : introuvable.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/inscriptions/[id]/convocation">) {
  const utilisateur = await exigerUtilisateur();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireConvocation(v.data.id, utilisateur));
}
