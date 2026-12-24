import { z } from "zod";
import { produireConvention, reponseDocument } from "@/lib/qualiopi/documents";
import { exigerUtilisateur } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Convention de formation (entreprise, financeur) ou contrat de formation (particulier à ses frais), en PDF :
// l'administration, ou le stagiaire lui-même pour son contrat. Sans session : connexion ; l'inscription d'un autre : introuvable.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/inscriptions/[id]/convention">) {
  const utilisateur = await exigerUtilisateur();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireConvention(v.data.id, utilisateur));
}
