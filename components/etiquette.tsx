import { X } from "lucide-react";
import type { CouleurTag } from "@/generated/prisma/enums";
import { guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

const VARIABLE: Record<CouleurTag, string> = {
  SARCELLE: "var(--tag-sarcelle)",
  ORANGE: "var(--tag-orange)",
  BLEU: "var(--tag-bleu)",
  ROSE: "var(--tag-rose)",
  OLIVE: "var(--tag-olive)",
  VIOLET: "var(--tag-violet)",
};

// Tag d'un membre (modèle Etiquette, lib/etiquettes.ts), à ne pas confondre avec un groupe d'accès (components/tag.tsx)
// : même pilule de 24 px et même texte dans sa teinte foncée, mais cernée de sa teinte sur la carte, sans voile, quand
// le groupe d'accès est plein. Les deux se côtoient sur la fiche élève et dans les automatisations : le contour dit «
// étiquette de l'admin », le plein « ce que l'élève peut ouvrir ». `onRetirer` : pastille de 28 px avec une croix de
// retrait ronde (sélecteur, fiche élève).
export function Etiquette({
  nom,
  couleur,
  onRetirer,
  libelleRetirer,
  desactive,
  className,
}: {
  nom: string;
  couleur: CouleurTag;
  onRetirer?: () => void;
  // Nom accessible de la croix, si « Retirer « X » » ne suffit pas (« Retirer le tag « X » de Marie »)
  libelleRetirer?: string;
  desactive?: boolean;
  className?: string;
}) {
  return (
    <span
      style={{ "--tag": VARIABLE[couleur] } as React.CSSProperties}
      className={cn(
        "filet-tag texte-tag inline-flex h-6 items-center gap-1.5 rounded-full border bg-surface px-2.5 text-xs font-medium whitespace-nowrap",
        onRetirer && "h-7 pr-1",
        className,
      )}
    >
      <span className="min-w-0 truncate">{nom}</span>
      {onRetirer ? (
        <button
          type="button"
          onClick={onRetirer}
          disabled={desactive}
          aria-label={libelleRetirer ?? `Retirer ${guillemets(nom)}`}
          className="relative grid size-5 flex-none place-items-center rounded-full transition-colors duration-150 ease-fil after:absolute after:-inset-1 pointer-coarse:after:-inset-3 hover:bg-[color-mix(in_srgb,var(--tag)_16%,transparent)] disabled:opacity-45"
        >
          <X className="size-3" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
