import { fonctionActive } from "@/lib/fonctions";
import { reponseDocument } from "@/lib/qualiopi/documents";
import { conventionDuJeton } from "@/lib/qualiopi/lien-convention";
import { pdfParLien } from "@/lib/qualiopi/signature-convention";

// Document à signer, puis exemplaire signé, pour le porteur du lien personnel. S'ouvre dans le navigateur : il se lit
// avant de se signer.
export async function GET(_request: Request, { params }: RouteContext<"/api/qualiopi/conventions/[jeton]">) {
  const id = conventionDuJeton((await params).jeton);
  const d = id && (await fonctionActive("qualiopi")) ? await pdfParLien(id) : null;
  if (!d) return reponseDocument({ ok: false, statut: 404, message: "Document introuvable. Demandez un nouveau lien à votre organisme de formation." });
  const reponse = reponseDocument({ ok: true, ...d });
  reponse.headers.set("content-disposition", `inline; filename="${d.fichier}"`);
  reponse.headers.set("x-robots-tag", "noindex");
  return reponse;
}
