import { NextResponse } from "next/server";
import { z } from "zod";
import { CHEMIN_LECON, cleAssistantValide, eleveParEmail, emailSchema, texteDeLecon } from "@/lib/assistant";
import { refusAppel } from "@/lib/debit-api";

// Agent du chat d'aide (n8n, lib/assistant.ts) : le texte d'une leçon, retrouvée par l'adresse que la recherche a
// donnée, si l'élève peut l'ouvrir. Une leçon fermée rend son titre et la raison, sans texte.
const corpsSchema = z.object({
  email: emailSchema,
  adresse: z.string().trim().max(500).regex(CHEMIN_LECON, "Adresse d'une leçon : …/formations/<formation>/<leçon>"),
});

export async function POST(request: Request) {
  const refus = refusAppel(request, "assistant", cleAssistantValide(request));
  if (refus) return refus;
  const corps = corpsSchema.safeParse(await request.json().catch(() => undefined));
  if (!corps.success) return NextResponse.json({ erreur: "corps_invalide", details: z.flattenError(corps.error).fieldErrors }, { status: 400 });
  try {
    const eleve = await eleveParEmail(corps.data.email);
    if (!eleve) return NextResponse.json({ erreur: "eleve_inconnu" }, { status: 404 });
    const [, formation, lecon] = corps.data.adresse.match(CHEMIN_LECON) ?? [];
    const texte = formation && lecon ? await texteDeLecon(eleve, formation, lecon) : null;
    if (!texte) return NextResponse.json({ erreur: "lecon_introuvable" }, { status: 404 });
    return NextResponse.json(texte);
  } catch (erreur) {
    console.error("[api/v1/assistant/lecon]", erreur);
    return NextResponse.json({ erreur: "erreur_interne" }, { status: 500 });
  }
}
