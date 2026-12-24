"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/tooltip";
import { cn } from "cn";

import type { SansClasseFonction } from "@/components/ui/dialog";
import { renduClonable } from "@/components/ui/rendu";

// Info-bulle : encre sur papier inversé, 12 px, flèche. Quelques mots de texte, jamais de lien ni de bouton dedans
// (Popover ou HoverCard pour ça). UI SDK les regroupe sans fournisseur : la suivante s'ouvre aussitôt.
// Défaut du projet : 500 ms avant l'ouverture (600 dans UI SDK).

function Tooltip({ delay = 500, ...props }: React.ComponentProps<typeof Base.Tooltip>) {
  return <Base.Tooltip delay={delay} {...props} />;
}

function TooltipTrigger({ render, ...props }: React.ComponentProps<typeof Base.TooltipTrigger>) {
  return <Base.TooltipTrigger render={renduClonable(render)} {...props} />;
}

function TooltipContent({ className, children, sideOffset = 6, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.TooltipContent>>) {
  return (
    <Base.TooltipContent
      sideOffset={sideOffset}
      className={cn(
        "inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1.5 overflow-visible rounded-md bg-foreground px-3 py-1.5 text-xs text-background transition-[opacity,scale] duration-100 ease-fil motion-reduce:transition-none data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[instant]:transition-none",
        className,
      )}
      {...props}
    >
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <Base.TooltipArrow className="size-2.5 rotate-45 rounded-[2px] bg-foreground data-[side=bottom]:-top-1 data-[side=left]:-right-1 data-[side=right]:-left-1 data-[side=top]:-bottom-1" />
        </>
      )}
    </Base.TooltipContent>
  );
}

// Touches du raccourci (⌘S, Ctrl+S), cachées aux lecteurs d'écran qui entendent aria-keyshortcuts.
function TooltipShortcut({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.TooltipShortcut>>) {
  return (
    <Base.TooltipShortcut
      className={cn("-mr-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-background/20 px-1 font-sans text-xs font-medium dark:bg-background/10", className)}
      {...props}
    />
  );
}

const createTooltipController = Base.createTooltipController;

export { createTooltipController, Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger };
