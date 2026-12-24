import { z } from "zod";
import { reponseDocument } from "@/lib/qualiopi/documents";
import { dossierAudit } from "@/lib/qualiopi/dossier";
import { exigerAdmin } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Dossier d'audit d'une session (ZIP : documents de chaque stagiaire, émargement, tableaux CSV, LISEZMOI) :
// administration seulement (élève : introuvable).
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/sessions/[id]/dossier">) {
  await exigerAdmin();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  const dossier = await dossierAudit(v.data.id);
  if (!dossier) return reponseDocument({ ok: false, statut: 404, message: "Session introuvable." });
  return reponseDocument({ ok: true, buffer: Buffer.from(dossier.zip), fichier: dossier.fichier }, "application/zip");
}
