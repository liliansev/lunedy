import { redirect } from "next/navigation";
import { z } from "zod";
import { produireEmargement, reponseDocument } from "@/lib/qualiopi/documents";
import { peutAnimerSession, utilisateurReel } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Feuille d'émargement d'une session (PDF, une page par créneau) : l'administration, et les formateurs de la session
// (peutAnimerSession, lib/session.ts). Tout autre compte : introuvable, comme une session qui n'existe pas.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/sessions/[id]/emargement">) {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) redirect("/connexion");
  const v = paramsSchema.safeParse(await params);
  if (!v.success || !(await peutAnimerSession(utilisateur, v.data.id))) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireEmargement(v.data.id));
}
