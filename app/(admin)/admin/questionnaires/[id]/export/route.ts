import { z } from "zod";
import { exportReponses } from "@/lib/qualiopi/resultats-questionnaires";
import { exigerAdmin } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });
const rechercheSchema = z.object({
  session: z.string().min(1).max(40).nullable(),
  moment: z
    .enum(["entree", "sortie"])
    .nullable()
    .catch(null)
    .transform((m) => (m === "entree" ? "ENTREE" : m === "sortie" ? "SORTIE" : null)),
});

// Export CSV des réponses d'un questionnaire (bouton « Exporter en CSV » de l'onglet Résultats), avec les filtres
// des résultats (?session=, ?moment=entree|sortie). Réservé à l'administration, comme le relevé d'assiduité.
export async function GET(request: Request, { params }: RouteContext<"/admin/questionnaires/[id]/export">) {
  await exigerAdmin();
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return new Response("Questionnaire introuvable.", { status: 404 });
  const url = new URL(request.url);
  const filtres = rechercheSchema.safeParse({ session: url.searchParams.get("session"), moment: url.searchParams.get("moment") });
  if (!filtres.success) return new Response("Filtres invalides.", { status: 400 });
  const resultat = await exportReponses(v.data.id, { sessionId: filtres.data.session, moment: filtres.data.moment });
  if (!resultat) return new Response("Questionnaire introuvable.", { status: 404 });
  return new Response(resultat.csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${resultat.fichier}"`,
      "cache-control": "no-store",
    },
  });
}
