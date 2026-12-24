import { z } from "zod";
import { releveAssiduite } from "@/lib/fiche-eleve";
import { exigerAdmin } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(64) });

// « Relevé d'assiduité (CSV) » de la fiche élève : réservé à l'administration (sans session : connexion ; élève :
// introuvable, comme les pages admin). Le fichier se télécharge sous le nom de l'élève et la date du jour (Paris).
export async function GET(_request: Request, { params }: RouteContext<"/api/admin/eleves/[id]/assiduite">) {
  await exigerAdmin();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return new Response("Élève introuvable.", { status: 404 });
  const releve = await releveAssiduite(v.data.id);
  if (!releve) return new Response("Élève introuvable.", { status: 404 });
  return new Response(releve.csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${releve.fichier}"`,
      "cache-control": "no-store",
    },
  });
}
