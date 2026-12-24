"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/segmented-control";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Contrôle segmenté : rail creux de 3 px aux coins de 12 px, sans filet en clair ; en sombre, cerné d'un filet (le
// creux se confondait avec le papier). Éléments de 32 px aux coins de 9 px, 13,5 px 500, écart de 7 px, icône de 15 px
// ; l'indicateur glisse sous l'élément coché : carte blanche, ombre posée, filet de contrôle (en sombre, le survol), et
// l'élément coché passe en encre 600. Un libellé texte réserve sa largeur en 600 : les voisins ne bougent pas au
// changement. Au doigt, 44 px de haut (cible-tactile). Composition de UI SDK : <SegmentedControl>
// <SegmentedControlIndicator /> <SegmentedControlItem value="…" /> … Le rail ne passe jamais à la ligne ni ne défile :
// le repli en icônes ou en menu se décide au-dessus (components/controle-segmente.tsx). `forme="pilule"` : rail,
// indicateur et éléments tout ronds (contrôle « Brouillon | Publiée » du constructeur). La forme se choisit par cette
// prop, jamais par un `rounded-full` passé en className : `cn` ne sait pas que `rounded-segment` ou `rounded-controle`
// (jetons du thème) et `rounded-full` se remplacent, garde les deux, et la feuille, rangée par ordre alphabétique, fait
// gagner `rounded-segment` : un choix carré dans une pilule.
type Forme = "carre" | "pilule";

const railVariants = cva(
  "relative isolate inline-flex max-w-full items-center gap-0.5 bg-sunken p-[3px] dark:shadow-[inset_0_0_0_1px_var(--line-strong)] data-vertical:flex-col data-vertical:items-stretch data-disabled:opacity-45",
  {
    variants: {
      // pleine : toute la ligne, éléments de largeur égale (téléphone)
      largeur: { auto: "", pleine: "flex w-full [&>[data-slot=segmented-control-item]]:flex-1" },
      forme: { carre: "rounded-controle", pilule: "rounded-full" },
    },
    defaultVariants: { largeur: "auto", forme: "carre" },
  },
);

function SegmentedControl<T extends string = string>({
  className,
  largeur,
  forme,
  ...props
}: Omit<React.ComponentProps<typeof Base.SegmentedControl<T>>, "className"> & VariantProps<typeof railVariants> & { className?: string }) {
  return <Base.SegmentedControl<T> className={cn(railVariants({ largeur, forme }), className)} {...props} />;
}

function SegmentedControlIndicator({
  className,
  forme = "carre",
  ...props
}: Omit<React.ComponentProps<typeof Base.SegmentedControlIndicator>, "className"> & { className?: string; forme?: Forme }) {
  return (
    <Base.SegmentedControlIndicator
      className={cn(
        // Rien de coché : l'indicateur n'a pas de boîte, mais son filet d'ombre dessinerait un point dans le coin (grilles
        // du jury et auto-évaluation, où une note peut manquer) ; il se cache tant qu'aucun choix ne le suit.
        "absolute -z-10 bg-surface shadow-[0_0_0_1px_var(--control-line),var(--elev-pose)] transition-[top,left,width,height] duration-200 ease-fil dark:bg-choisi [&:not(:has(~[data-checked]))]:hidden",
        "top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width)",
        forme === "pilule" ? "rounded-full" : "rounded-segment",
        className,
      )}
      {...props}
    />
  );
}

function SegmentedControlItem({
  className,
  children,
  forme = "carre",
  ...props
}: Omit<React.ComponentProps<typeof Base.SegmentedControlItem>, "className"> & { className?: string; forme?: Forme }) {
  return (
    <Base.SegmentedControlItem
      className={cn(
        "anneau-dedans relative cible-tactile inline-flex h-8 shrink-0 items-center justify-center gap-[7px] px-3 text-[0.84375rem] font-medium whitespace-nowrap text-ink-2 transition-colors duration-180 ease-fil select-none hover:text-ink active:text-ink active:duration-0 data-checked:font-semibold data-checked:text-ink data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0 [&_svg]:text-ink-3 data-checked:[&_svg]:text-ink",
        forme === "pilule" ? "rounded-full" : "rounded-segment",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        // Deux couches : la largeur en 600 (invisible) et le libellé à la graisse de l'élément
        <span className="grid *:col-start-1 *:row-start-1">
          <span aria-hidden="true" className="invisible font-semibold">
            {children}
          </span>
          <span>{children}</span>
        </span>
      ) : (
        children
      )}
    </Base.SegmentedControlItem>
  );
}

export { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem };
