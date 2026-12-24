"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/toolbar";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Barre d'outils (éditeur riche, toile des automatisations) : un seul arrêt de tabulation, les flèches passent d'un
// outil à l'autre, Début et Fin vont aux bouts. Une seule ligne qui défile au besoin (au téléphone, ni retour à la ligne
// ni séparateur orphelin). Outils fantômes de 32 px, ronds comme tous les boutons (2026-12-10), anneau rentré, 44 px au doigt.
// Au doigt, la barre se rembourre de 6 px (marge négative égale) : elle défile, donc rognerait la zone de 44 px de ses outils.
// Une barre qui défile vraiment (éditeur au téléphone) reçoit `fondu-defilement-x` : le bord où il reste des outils s'estompe.
// Pas d'office : un masque rogne l'ombre d'une barre flottante (toile des automatisations).
// - action (Lien, Insérer…) : <ToolbarButton> ; icône seule : size="icone" et aria-label ;
// - mise en forme qui reste enfoncée (gras, italique) : <Toggle variant="outil" size="icone"> (components/ui/toggle.tsx),
//   seule ou dans un <ToggleGroup> : elle rejoint la navigation de la barre ;
// - menu : <ToolbarButton render={<MenuTrigger />}> dans le <Menu>.
// Un outil désactivé reste atteignable aux flèches (aria-disabled), pour qu'une infobulle dise pourquoi.

function Toolbar({ className, ...props }: Omit<React.ComponentProps<typeof Base.Toolbar>, "className"> & { className?: string }) {
  return (
    <Base.Toolbar
      className={cn(
        "flex min-w-0 items-center gap-0.5 overflow-x-auto pointer-coarse:-m-1.5 pointer-coarse:p-1.5 [scrollbar-width:none] data-vertical:flex-col data-vertical:items-stretch data-vertical:overflow-x-visible [&::-webkit-scrollbar]:hidden",
        className,
      )}
      {...props}
    />
  );
}

const outilVariants = cva(
  "anneau-dedans relative cible-tactile inline-flex flex-none items-center justify-center rounded-full border border-transparent font-semibold whitespace-nowrap text-ink-2 transition-[background-color,color] duration-180 ease-fil select-none hover:bg-hover hover:text-ink active:bg-hover active:text-ink active:duration-0 aria-expanded:bg-hover aria-expanded:text-ink data-disabled:opacity-45 data-disabled:hover:bg-transparent data-disabled:hover:text-ink-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      size: {
        texte: "h-8 gap-1.5 px-2.5 text-[0.8125rem]",
        icone: "size-8",
      },
    },
    defaultVariants: { size: "texte" },
  },
);

function ToolbarButton({
  className,
  size,
  ...props
}: Omit<React.ComponentProps<typeof Base.ToolbarButton>, "className"> & VariantProps<typeof outilVariants> & { className?: string }) {
  return <Base.ToolbarButton className={cn(outilVariants({ size }), className)} {...props} />;
}

function ToolbarLink({
  className,
  size,
  ...props
}: Omit<React.ComponentProps<typeof Base.ToolbarLink>, "className"> & VariantProps<typeof outilVariants> & { className?: string }) {
  return <Base.ToolbarLink className={cn(outilVariants({ size }), className)} {...props} />;
}

// Champ court dans la barre (recherche, taille) : il garde Début, Fin et les flèches pour son curseur.
function ToolbarInput({ className, ...props }: Omit<React.ComponentProps<typeof Base.ToolbarInput>, "className"> & { className?: string }) {
  return (
    <Base.ToolbarInput
      className={cn(
        "h-8 min-w-0 flex-none rounded-md border border-control bg-surface px-2.5 text-[0.8125rem] text-ink placeholder:text-indicatif data-disabled:opacity-45",
        className,
      )}
      {...props}
    />
  );
}

// Ensemble nommé d'outils voisins (aria-label).
function ToolbarGroup({ className, ...props }: Omit<React.ComponentProps<typeof Base.ToolbarGroup>, "className"> & { className?: string }) {
  return <Base.ToolbarGroup className={cn("flex flex-none items-center gap-0.5 data-vertical:flex-col", className)} {...props} />;
}

// Trait entre deux ensembles : il court en travers de la barre (vertical dans une barre horizontale).
function ToolbarSeparator({ className, ...props }: Omit<React.ComponentProps<typeof Base.ToolbarSeparator>, "className"> & { className?: string }) {
  return (
    <Base.ToolbarSeparator
      className={cn(
        "flex-none bg-line-strong data-vertical:mx-1 data-vertical:h-5 data-vertical:w-px data-horizontal:my-1 data-horizontal:h-px data-horizontal:w-5",
        className,
      )}
      {...props}
    />
  );
}

export { Toolbar, ToolbarButton, ToolbarLink, ToolbarInput, ToolbarGroup, ToolbarSeparator };
