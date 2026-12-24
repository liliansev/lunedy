import { z } from "zod";
import { reponseDocument } from "@/lib/qualiopi/documents";
import { resultatsEpreuve } from "@/lib/qualiopi/jury/dossier";
import { exigerAdmin } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Résultats d'une épreuve de certification (CSV pour tableur : une ligne par candidat, score de chaque compétence) :
// administration seulement (tout autre compte : introuvable).
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/epreuves/[id]/resultats">) {
  await exigerAdmin();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  const resultats = await resultatsEpreuve(v.data.id);
  if (!resultats) return reponseDocument({ ok: false, statut: 404, message: "Épreuve introuvable." });
  return reponseDocument({ ok: true, buffer: Buffer.from(resultats.contenu, "utf8"), fichier: resultats.fichier }, "text/csv; charset=utf-8");
}
