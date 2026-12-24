"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/resizable";
import { cn } from "@/lib/utils";

// Panneaux redimensionnables (toile des automatisations et son panneau, éditeur et aperçu) : une poignée d'un filet de
// 1 px entre deux panneaux, qui s'épaissit en accent (encre, jaune en sombre) au survol, au glisser et au focus clavier (flèches, Maj pour un grand
// pas, Entrée replie un panneau `collapsible`). Sa zone de prise déborde du filet (10 px, 24 px au doigt) sans styles.
// Le groupe doit avoir une taille ; chaque panneau prend `defaultSize`, `minSize`, `maxSize` en % ou avec une unité
// (« 360px »). `autoSaveId` garde la disposition d'une visite à l'autre.
// Composition : <Resizable> <ResizablePanel /> <ResizableHandle aria-label="Redimensionner …" /> <ResizablePanel />
// </Resizable>.

function Resizable({ className, ...props }: Omit<React.ComponentProps<typeof Base.Resizable>, "className"> & { className?: string }) {
  return <Base.Resizable className={cn("min-h-0 min-w-0", className)} {...props} />;
}

function ResizablePanel({ className, ...props }: Omit<React.ComponentProps<typeof Base.ResizablePanel>, "className"> & { className?: string }) {
  return <Base.ResizablePanel className={cn("min-h-0 min-w-0 overflow-hidden", className)} {...props} />;
}

// Le filet est dessiné par ::after, centré sur la poignée : il s'épaissit sans décaler les panneaux.
function ResizableHandle({ className, ...props }: Omit<React.ComponentProps<typeof Base.ResizableHandle>, "className"> & { className?: string }) {
  return (
    <Base.ResizableHandle
      className={cn(
        "relative flex shrink-0 items-center justify-center bg-line outline-offset-0 data-horizontal:w-px data-vertical:h-px data-disabled:pointer-events-none",
        "after:absolute after:bg-transparent after:transition-colors after:duration-150 data-horizontal:after:inset-y-0 data-horizontal:after:left-1/2 data-horizontal:after:w-[3px] data-horizontal:after:-translate-x-1/2 data-vertical:after:inset-x-0 data-vertical:after:top-1/2 data-vertical:after:h-[3px] data-vertical:after:-translate-y-1/2",
        "data-dragging:after:bg-primary data-hovering:after:bg-primary focus-visible:after:bg-primary",
        className,
      )}
      {...props}
    />
  );
}

export { Resizable, ResizablePanel, ResizableHandle };
