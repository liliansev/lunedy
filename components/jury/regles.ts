import type { ResultatGrille } from "@/lib/qualiopi/jury/calcul";
import { FINE } from "@/lib/typographie";
import type { STATUTS_PASSAGE } from "@/lib/validations/jury";

// Règles de l'espace jury partagées par le serveur (lib/qualiopi/jury/notation.ts, qui les réexporte) et l'écran de
// notation (bouton « Signer » désactivé, raison dite). Pures, sans `server-only`.

export type StatutPassage = (typeof STATUTS_PASSAGE)[number];

// Une grille se signe quand tous ses critères sont notés et que le candidat n'est pas marqué absent. La synthèse vide
// n'empêche rien : l'écran l'annonce seulement.
export function peutSigner(
  r: Pick<ResultatGrille, "complet" | "criteresNotes" | "criteresTotal">,
  statut: StatutPassage,
): { ok: true } | { ok: false; raison: string } {
  if (statut === "ABSENT") return { ok: false, raison: `Candidat absent${FINE}: la grille ne se signe pas` };
  if (r.complet) return { ok: true };
  if (r.criteresTotal === 0) return { ok: false, raison: "La grille n’a aucun critère à noter" };
  const reste = r.criteresTotal - r.criteresNotes;
  return { ok: false, raison: reste === 1 ? "Notez le dernier critère pour signer" : `Notez les ${reste} critères restants pour signer` };
}

// Observation et synthèse : texte rogné, vide = rien
export const texteOuNull = (texte: string | null | undefined) => (texte?.trim() ? texte.trim() : null);
