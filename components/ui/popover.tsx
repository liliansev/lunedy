"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/popover";
import { cn } from "cn";

import type { SansClasseFonction } from "@/components/ui/dialog";
import { APPARITION_FLOTTANTE } from "@/components/ui/menu";
import { renduClonable } from "@/components/ui/rendu";

// Carte flottante : papier, filet, coins de 12 px, ombre flottante, même apparition que les menus. Rendue sur place,
// dans la couche du dessus : sous une scène `.dark`, elle en prend le thème. Une popover qui contient un <form> ne se
// pose pas dans un autre <form> (sinon `container`).

function Popover(props: React.ComponentProps<typeof Base.Popover>) {
  return <Base.Popover {...props} />;
}

function PopoverTrigger({ render, ...props }: React.ComponentProps<typeof Base.PopoverTrigger>) {
  return <Base.PopoverTrigger render={renduClonable(render)} {...props} />;
}

export const CARTE_FLOTTANTE =
  "flex w-72 max-w-(--available-width) flex-col gap-2.5 rounded-xl border border-line bg-popover p-3 text-sm text-popover-foreground shadow-flottant outline-none";

function PopoverContent({ className, sideOffset = 4, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.PopoverContent>>) {
  return <Base.PopoverContent sideOffset={sideOffset} className={cn(CARTE_FLOTTANTE, APPARITION_FLOTTANTE, className)} {...props} />;
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="popover-header" className={cn("flex flex-col gap-0.5", className)} {...props} />;
}

function PopoverTitle({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.PopoverTitle>>) {
  return <Base.PopoverTitle className={cn("titre-carte text-ink", className)} {...props} />;
}

function PopoverDescription({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.PopoverDescription>>) {
  return <Base.PopoverDescription className={cn("texte-meta text-ink-3", className)} {...props} />;
}

function PopoverClose({ render, ...props }: React.ComponentProps<typeof Base.PopoverClose>) {
  return <Base.PopoverClose render={renduClonable(render)} {...props} />;
}

const PopoverShortcut = Base.PopoverShortcut;
const createPopoverController = Base.createPopoverController;

export { createPopoverController, Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverHeader, PopoverShortcut, PopoverTitle, PopoverTrigger };
