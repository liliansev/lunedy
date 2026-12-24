import { NextResponse } from "next/server";
import { z } from "zod";
import { cleAssistantValide, eleveParEmail, emailSchema, rechercheEleve, resumeEleve } from "@/lib/assistant";
import { refusAppel } from "@/lib/debit-api";

// Agent du chat d'aide (n8n, lib/assistant.ts) : qui est l'élève (formations, avancée, accès) et, avec `q`, ce que ses
// formations disent de ces mots (leçons, modules, chapitres des vidéos, avec leur adresse). Sans `q`, le résumé seul.
const corpsSchema = z.object({
  email: emailSchema,
  q: z.string().trim().max(200).optional(),
  limite: z.number().int().min(1).max(20).default(8),
});

export async function POST(request: Request) {
  const refus = refusAppel(request, "assistant", cleAssistantValide(request));
  if (refus) return refus;
  const corps = corpsSchema.safeParse(await request.json().catch(() => undefined));
  if (!corps.success) return NextResponse.json({ erreur: "corps_invalide", details: z.flattenError(corps.error).fieldErrors }, { status: 400 });
  try {
    const eleve = await eleveParEmail(corps.data.email);
    if (!eleve) return NextResponse.json({ erreur: "eleve_inconnu" }, { status: 404 });
    const [resume, recherche] = await Promise.all([resumeEleve(eleve), corps.data.q ? rechercheEleve(eleve, corps.data.q, corps.data.limite) : null]);
    return NextResponse.json({ eleve: resume, recherche });
  } catch (erreur) {
    console.error("[api/v1/assistant/recherche]", erreur);
    return NextResponse.json({ erreur: "erreur_interne" }, { status: 500 });
  }
}
