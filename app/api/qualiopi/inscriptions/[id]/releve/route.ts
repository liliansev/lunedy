import { z } from "zod";
import { produireReleve, reponseDocument } from "@/lib/qualiopi/documents";
import { exigerAdmin } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Relevé de réalisation (PDF, preuve d'assiduité à distance) : administration seulement (élève : introuvable).
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/inscriptions/[id]/releve">) {
  await exigerAdmin();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireReleve(v.data.id));
}
