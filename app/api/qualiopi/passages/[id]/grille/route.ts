import { redirect } from "next/navigation";
import { z } from "zod";
import { produireGrilleJury, reponseDocument } from "@/lib/qualiopi/documents";
import { utilisateurReel } from "@/lib/session";

const paramsSchema = z.object({ id: z.string().min(1).max(40) });

// Grille d'évaluation d'un passage d'épreuve de certification (PDF A4) : l'administration et les jurés du passage
// (brouillon compris), le candidat une fois la grille gelée ; tout autre compte, ou le candidat avant le gel :
// introuvable. Sur l'utilisateur réel (exigerUtilisateur ramènerait un juré à ELEVE).
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/passages/[id]/grille">) {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) redirect("/connexion");
  const v = paramsSchema.safeParse(await params);
  if (!v.success) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable." });
  return reponseDocument(await produireGrilleJury(v.data.id, utilisateur));
}
