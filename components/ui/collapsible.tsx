"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/collapsible";
import { cn } from "@/lib/utils";

// Repli isolé (une section, la vue tableau d'un graphique) ; des sections en série (modules d'un programme) sont un
// <Accordion>. Le déclencheur fait tourner tout enfant marqué data-chevron (ChevronDown de 18 px) d'un demi-tour en
// 200 ms quand il est ouvert (data-open) ; le panneau glisse en hauteur en 200 ms (il reste monté jusqu'à la fin).
// Focus : anneau de la règle de base, rentré (le déclencheur occupe souvent toute la largeur d'une liste).

export const DECLENCHEUR_REPLI =
  "anneau-dedans cursor-pointer transition-colors duration-150 ease-fil [&_[data-chevron]]:text-ink-3 [&_[data-chevron]]:transition-transform [&_[data-chevron]]:duration-200 [&_[data-chevron]]:ease-fil data-open:[&_[data-chevron]]:rotate-180 data-disabled:cursor-default";

function Collapsible({ className, ...props }: Omit<React.ComponentProps<typeof Base.Collapsible>, "className"> & { className?: string }) {
  return <Base.Collapsible className={className} {...props} />;
}

function CollapsibleTrigger({ className, ...props }: Omit<React.ComponentProps<typeof Base.CollapsibleTrigger>, "className"> & { className?: string }) {
  return <Base.CollapsibleTrigger className={cn(DECLENCHEUR_REPLI, className)} {...props} />;
}

function CollapsiblePanel({ className, ...props }: Omit<React.ComponentProps<typeof Base.CollapsiblePanel>, "className"> & { className?: string }) {
  return (
    <Base.CollapsiblePanel
      className={cn(
        "h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-fil data-ending-style:h-0 data-starting-style:h-0",
        className,
      )}
      {...props}
    />
  );
}

export { Collapsible, CollapsibleTrigger, CollapsiblePanel };
