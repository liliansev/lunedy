"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/scroll-area";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Zone de défilement : le navigateur défile (molette, doigt, clavier, recherche dans la page), UI SDK suit les bords.
// Règle des listes qui défilent (constat NOUVEAU-B-1) : le contenu s'efface sur 24 px du côté où il reste caché
// (`fondu`, masque : il suit tous les fonds, papier, carte ou scène), et le fondu grandit avec ce qui reste à voir.
// Sans <ScrollAreaScrollbar>, les barres du navigateur restent (couleurs de globals.css) ; avec, une barre fine qui ne
// paraît qu'au défilement ou au survol (type="hover", défaut de UI SDK).
// Composition : <ScrollArea> <ScrollAreaViewport> <ScrollAreaContent>…</ScrollAreaContent> </ScrollAreaViewport>
// <ScrollAreaScrollbar><ScrollAreaThumb /></ScrollAreaScrollbar> </ScrollArea>. Donner une taille à la racine.
const racineVariants = cva("relative min-h-0 min-w-0", {
  variants: {
    fondu: {
      aucun: "",
      x: "[mask-image:linear-gradient(to_right,transparent,black_min(24px,var(--scroll-area-overflow-x-start,0px)),black_calc(100%-min(24px,var(--scroll-area-overflow-x-end,0px))),transparent)]",
      y: "[mask-image:linear-gradient(to_bottom,transparent,black_min(24px,var(--scroll-area-overflow-y-start,0px)),black_calc(100%-min(24px,var(--scroll-area-overflow-y-end,0px))),transparent)]",
      // En bas seulement : pour une liste dont un en-tête reste collé en haut (le programme de la leçon), que le fondu
      // du haut effacerait ; les lignes passent sous l'en-tête, rien ne paraît tranché.
      bas: "[mask-image:linear-gradient(to_bottom,black_calc(100%-min(24px,var(--scroll-area-overflow-y-end,0px))),transparent)]",
    },
  },
  defaultVariants: { fondu: "aucun" },
});

function ScrollArea({
  className,
  fondu,
  ...props
}: Omit<React.ComponentProps<typeof Base.ScrollArea>, "className"> & VariantProps<typeof racineVariants> & { className?: string }) {
  return <Base.ScrollArea className={cn(racineVariants({ fondu }), className)} {...props} />;
}

// Le vrai défileur. Il devient arrêt de tabulation quand il défile sans rien de focalisable : anneau rentré.
function ScrollAreaViewport({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaViewport>, "className"> & { className?: string }) {
  return <Base.ScrollAreaViewport className={cn("anneau-dedans size-full rounded-[inherit]", className)} {...props} />;
}

function ScrollAreaContent({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaContent>, "className"> & { className?: string }) {
  return <Base.ScrollAreaContent className={className} {...props} />;
}

function ScrollAreaScrollbar({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaScrollbar>, "className"> & { className?: string }) {
  return (
    <Base.ScrollAreaScrollbar
      className={cn(
        "flex touch-none p-0.5 opacity-0 transition-opacity duration-150 ease-fil select-none data-visible:opacity-100 data-horizontal:h-2.5 data-horizontal:flex-col data-vertical:w-2.5",
        className,
      )}
      {...props}
    />
  );
}

function ScrollAreaThumb({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaThumb>, "className"> & { className?: string }) {
  return (
    <Base.ScrollAreaThumb
      className={cn("relative flex-1 rounded-full bg-line-strong transition-colors duration-150 hover:bg-ink-3 data-dragging:bg-ink-3", className)}
      {...props}
    />
  );
}

function ScrollAreaCorner({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaCorner>, "className"> & { className?: string }) {
  return <Base.ScrollAreaCorner className={className} {...props} />;
}

// Bouton « revenir à la fin » (fil qui suit la fin avec stickToEnd) : inerte tant que la vue est au bout.
function ScrollAreaScrollToEnd({ className, ...props }: Omit<React.ComponentProps<typeof Base.ScrollAreaScrollToEnd>, "className"> & { className?: string }) {
  return (
    <Base.ScrollAreaScrollToEnd
      className={cn(
        "absolute bottom-3 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-[0.8125rem] font-semibold text-ink opacity-0 shadow-pose transition-opacity duration-150 ease-fil data-visible:opacity-100 [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export { ScrollArea, ScrollAreaViewport, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaCorner, ScrollAreaScrollToEnd };
