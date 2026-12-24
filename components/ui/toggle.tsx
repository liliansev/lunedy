"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Bascule : pastille ; enfoncée = pleine à l'encre du bouton d'action (--cta : anthracite en clair, blanc cassé en
// sombre), texte et icône en --on-cta (« Terminée », « Marque-page », « Me rappeler »). Mêmes mesures, focus (règle de
// base), pressé et zone de toucher de 44 px que le bouton. - default : discrète au repos ; outline : secondaire (carte,
// filet appuyé, ombre posée) ; - outil : bouton d'une barre d'outils (components/ui/toolbar.tsx) : fantôme rond
// (2026-12-10, tous les boutons sont ronds), enfoncé = plein à l'encre, comme les autres (gras, italique de l'éditeur),
// à poser avec size="icone". Un choix parmi quelques options n'est pas un groupe de bascules : <SegmentedControl>.
const toggleVariants = cva(
  "relative cible-tactile inline-flex shrink-0 items-center justify-center gap-2 border border-transparent font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow] duration-180 ease-fil select-none active:duration-0 data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "rounded-full bg-transparent text-ink-2 hover:bg-hover hover:text-ink active:bg-hover data-pressed:border-transparent data-pressed:bg-cta data-pressed:text-on-cta data-pressed:hover:bg-cta-survol data-pressed:hover:text-on-cta",
        outline:
          "rounded-full border-line-strong bg-surface text-ink shadow-pose hover:border-control hover:bg-hover active:bg-hover data-pressed:border-transparent data-pressed:bg-cta data-pressed:text-on-cta data-pressed:shadow-none data-pressed:hover:bg-cta-survol",
        outil:
          "anneau-dedans rounded-full text-ink-2 hover:bg-hover hover:text-ink active:bg-hover data-pressed:bg-cta data-pressed:text-on-cta data-pressed:hover:bg-cta-survol data-pressed:hover:text-on-cta",
      },
      size: {
        default: "h-10 min-w-10 px-4 text-sm max-sm:h-9 max-sm:min-w-9 max-sm:px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        sm: "h-8 min-w-8 gap-1.5 px-3 text-[0.8125rem] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-12 min-w-12 px-5 text-sm has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icone: "size-8 text-[0.8125rem]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ToggleProps = Omit<React.ComponentProps<typeof Base.Toggle>, "className"> & VariantProps<typeof toggleVariants> & { className?: string };

function Toggle({ className, variant, size, ...props }: ToggleProps) {
  return <Base.Toggle className={cn(toggleVariants({ variant, size }), className)} {...props} />;
}

// Groupe de bascules : une valeur en tableau (onValueChange(valeurs, details)), un seul arrêt de tabulation, les
// flèches passent d'une bascule à l'autre sans rien enfoncer. Chaque <Toggle> du groupe porte une `value`.
function ToggleGroup<T extends string = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Base.ToggleGroup<T>>, "className"> & { className?: string }) {
  return <Base.ToggleGroup<T> className={cn("flex w-fit items-center gap-1 data-vertical:flex-col data-vertical:items-stretch", className)} {...props} />;
}

// Icône à côté du libellé, cachée aux lecteurs d'écran (le texte nomme la bascule). `mirror` pour une icône qui
// indique un sens.
function ToggleIcon({ className, ...props }: Omit<React.ComponentProps<typeof Base.ToggleIcon>, "className"> & { className?: string }) {
  return <Base.ToggleIcon className={cn("inline-flex shrink-0", className)} {...props} />;
}

export { Toggle, ToggleGroup, ToggleIcon, toggleVariants };
