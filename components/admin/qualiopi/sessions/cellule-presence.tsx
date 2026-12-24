import { Check } from "lucide-react";
import type { EtatAbsence } from "@/lib/qualiopi/emargement-regles";

// Présence d'un stagiaire à un créneau, dans les grilles d'émargement de l'administration et du formateur : l'heure de
// signature, l'absence notée, « non attendu » (entré après, sorti avant), sinon rien de signé.
export function CellulePresence({ heure, absence, attendu = true }: { heure?: string; absence?: EtatAbsence; attendu?: boolean }) {
  if (heure)
    return (
      <span className="inline-flex items-center gap-1 text-success-text">
        <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
        <span className="donnee text-xs">{heure}</span>
        <span className="sr-only">signé</span>
      </span>
    );
  if (!attendu) return <span className="text-xs text-ink-3">Non attendu</span>;
  if (absence) return <span className="text-xs text-ink-2">{absence === "justifiee" ? "Absence justifiée" : "Absence non justifiée"}</span>;
  return (
    <span className="texte-meta text-ink-3">
      <span aria-hidden="true">·</span>
      <span className="sr-only">pas signé</span>
    </span>
  );
}
