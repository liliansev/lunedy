"use client";

import { Check } from "lucide-react";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import type { StatutPublication } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

// Publication d'une formation ou d'une leçon : deux positions « Brouillon | Publiée » dans une pilule, la position
// choisie à l'encre (--cta), jamais à l'accent ; « Publiée » choisie porte une coche, pour que l'état ne se lise pas
// qu'à la couleur. Remplace l'interrupteur « Publiée » de l'en-tête de la formation et de la leçon, et sert dans le
// panneau de la leçon. `raison` : ce qui manque pour publier ; « Publiée » est alors grisée et la raison est reliée au
// contrôle (`idRaison`, lue par les lecteurs d'écran). Une leçon déjà publiée à qui il manque quelque chose reste
// dépubliable. Même taille partout, doigt compris (34 px, segments de 26 px) : agrandi au toucher, il prenait la moitié
// de la barre du téléphone. Au téléphone, il vit sous le grand titre, pas dans la barre collante. Tout rond
// (`forme="pilule"`) : un `rounded-full` en className laissait le choix à l'encre en coins de 8 px.
export function ControlePublication({
  statut,
  onChange,
  raison = null,
  idRaison,
  libelle = "Publication",
  className,
}: {
  statut: StatutPublication;
  onChange: (statut: StatutPublication) => void;
  raison?: string | null;
  idRaison?: string;
  libelle?: string;
  className?: string;
}) {
  const publiee = statut === "PUBLIEE";
  const bloquee = raison !== null && !publiee;
  return (
    <SegmentedControl<StatutPublication>
      aria-label={libelle}
      aria-describedby={bloquee ? idRaison : undefined}
      value={statut}
      forme="pilule"
      onValueChange={(v) => {
        if (v !== null && v !== statut) onChange(v);
      }}
      className={cn(
        // Pilule cernée du filet appuyé, sur le papier gris ; en sombre, le filet suffit (pas d'ombre intérieure en plus).
        "gap-0 border border-line-strong bg-surface-2 p-[3px] dark:shadow-none",
        className,
      )}
    >
      <SegmentedControlIndicator forme="pilule" className="bg-cta shadow-none dark:bg-cta" />
      {(["BROUILLON", "PUBLIEE"] as const).map((valeur) => (
        <SegmentedControlItem
          key={valeur}
          value={valeur}
          forme="pilule"
          disabled={valeur === "PUBLIEE" && bloquee}
          className={cn(
            "h-[26px] gap-1.5 px-3 text-[0.8125rem] font-medium text-ink-3 [&_svg]:size-3.5",
            "data-checked:font-medium data-checked:text-on-cta data-checked:hover:text-on-cta data-checked:[&_svg]:text-on-cta",
          )}
        >
          {valeur === "PUBLIEE" && publiee ? <Check strokeWidth={2.25} aria-hidden="true" /> : null}
          <span>{valeur === "PUBLIEE" ? "Publiée" : "Brouillon"}</span>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
