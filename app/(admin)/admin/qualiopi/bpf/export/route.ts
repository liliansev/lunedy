import { z } from "zod";
import { bilanPedagogiqueFinancier, csvBpf, exerciceParDefaut } from "@/lib/qualiopi/bpf";
import { exigerAdmin } from "@/lib/session";

const rechercheSchema = z.object({ exercice: z.coerce.number().int().min(2000).max(2100).optional() });

// Bilan pédagogique et financier en CSV (tableur français), administration seulement
export async function GET(request: Request) {
  await exigerAdmin();
  const v = rechercheSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!v.success) return new Response("Exercice invalide.", { status: 400 });
  const exercice = v.data.exercice ?? exerciceParDefaut();
  let csv: string;
  try {
    csv = csvBpf(await bilanPedagogiqueFinancier(exercice));
  } catch (e) {
    console.error("[bpf] export en échec", e);
    return new Response("Le bilan n’a pas pu être calculé. Réessayez dans un instant.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="bilan-pedagogique-financier-${exercice}.csv"`,
      "cache-control": "no-store",
    },
  });
}
