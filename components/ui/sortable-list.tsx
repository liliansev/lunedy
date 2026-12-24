"use client";

import type * as React from "react";
import { createParts } from "@ui-sdk/react/primitive";
import { sortableList } from "@/lib/ui-sdk/sortable-list";
import { cn } from "@/lib/utils";

// Liste réordonnable (lib/ui-sdk/sortable-list.ts, sur createReorder de UI SDK) : modules et leçons du constructeur.
// La ligne saisie se soulève (carte, ombre flottante) et suit le pointeur (--drag-x, --drag-y) ; au clavier, elle reste
// en place, cernée d'un filet d'accent, pendant que ses voisines s'écartent. La poignée : un bouton fantôme de 32 px
// (44 px au doigt) qui montre la main de saisie ; elle porte le nom (« Déplacer « Titre » ») et les consignes.
// Composition : <SortableList value={ordre} onValueChange={(ordre, details) => …} aria-label="…">
//   {({ order }) => order.map((id) => <SortableListItem key={id} value={id}> <SortableListHandle aria-label="…">
//   <GripVertical /></SortableListHandle> … </SortableListItem>)} </SortableList>
const parts = createParts(sortableList, { root: "ol", item: "li", handle: "button" });

function SortableList({ className, ...props }: Omit<React.ComponentProps<typeof parts.Root>, "className"> & { className?: string }) {
  return <parts.Root className={cn("grid", className)} {...props} />;
}

function SortableListItem({ className, ...props }: Omit<React.ComponentProps<typeof parts.Item>, "className"> & { className?: string }) {
  return (
    <parts.Item
      className={cn(
        "relative bg-[inherit] transition-[box-shadow,background-color] duration-150 ease-fil",
        "data-moving:z-10 data-moving:rounded-md data-moving:shadow-[0_0_0_1.5px_var(--primary)]",
        "data-dragging:translate-x-(--drag-x,0) data-dragging:translate-y-(--drag-y,0) data-dragging:bg-surface data-dragging:shadow-flottant data-dragging:select-none",
        className,
      )}
      {...props}
    />
  );
}

function SortableListHandle({ className, ...props }: Omit<React.ComponentProps<typeof parts.Handle>, "className"> & { className?: string }) {
  return (
    <parts.Handle
      className={cn(
        "anneau-dedans relative cible-tactile inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-ink-3 transition-colors duration-150 ease-fil select-none hover:bg-hover hover:text-ink active:cursor-grabbing data-moving:bg-hover data-moving:text-ink [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export { SortableList, SortableListItem, SortableListHandle };
