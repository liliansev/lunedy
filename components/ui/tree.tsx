"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/tree";
import { cn } from "cn";
import { CheckIcon, ChevronRightIcon, MinusIcon } from "lucide-react";

import { guillemets } from "@/lib/typographie";

// Arbre (hiérarchie parcourue au clavier : programme d'une formation dans l'admin) : rangées de 36 px aux coins de
// 10 px, retrait de 16 px par niveau, chevron qui tourne à l'ouverture. Rangée sélectionnée sur voile jaune, page
// courante en encre 600 ; focus au clavier : l'anneau vers l'intérieur sur la rangée (le focus est sur l'élément).

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function annonceArbre(changement: Base.TreeAnnouncement) {
  if (changement.type === "expanded") return `${guillemets(changement.label)} ouvert`;
  if (changement.type === "collapsed") return `${guillemets(changement.label)} fermé`;
  if (changement.type === "loading") return `Chargement de ${guillemets(changement.label)}`;
  return `${guillemets(changement.label)} n'a pas pu se charger`;
}

function Tree<Mode extends Base.TreeMode = "single">(props: Base.TreeProps<Mode> & { className?: string }) {
  return (
    <Base.Tree<Mode>
      {...props}
      announcement={props.announcement ?? annonceArbre}
      pendingAnnouncement={props.pendingAnnouncement ?? "En cours"}
      className={cn("flex flex-col gap-px text-sm text-ink outline-none", props.className)}
    />
  );
}

function TreeItem({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TreeItem>>) {
  return <Base.TreeItem className={cn("outline-none focus-clavier:*:data-[slot=tree-label]:shadow-[inset_0_0_0_2px_var(--anneau)]", className)} {...props} />;
}

function TreeItemLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TreeItemLabel>>) {
  return (
    <Base.TreeItemLabel
      className={cn(
        "relative flex min-h-9 cursor-default items-center gap-2 rounded-md py-1.5 pr-2 pl-[calc((var(--tree-level,1)-1)*16px+8px)] text-ink select-none transition-colors duration-150 ease-fil hover:bg-hover data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[pending]:opacity-60 data-[selected]:bg-choisi data-[current]:font-semibold [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-3 [&_svg:not([class*='size-'])]:size-4 not-data-[branch]:pl-[calc((var(--tree-level,1)-1)*16px+32px)]",
        className,
      )}
      {...props}
    />
  );
}

// Chevron d'une branche, dans son libellé ; il tourne d'un quart à l'ouverture.
function TreeItemIndicator({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.TreeItemIndicator>>) {
  return (
    <Base.TreeItemIndicator
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center transition-transform duration-150 ease-fil data-[expanded]:rotate-90 motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      {children ?? <ChevronRightIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.TreeItemIndicator>
  );
}

function TreeItemCheckbox({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.TreeItemCheckbox>>) {
  return (
    <Base.TreeItemCheckbox
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-control-line bg-surface text-on-cta data-[checked]:border-cta data-[checked]:bg-cta data-[indeterminate]:border-cta data-[indeterminate]:bg-cta",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <CheckIcon className="hidden size-3 text-on-cta in-data-[checked]:block" strokeWidth={2.5} aria-hidden="true" />
          <MinusIcon className="hidden size-3 text-on-cta in-data-[indeterminate]:block" strokeWidth={2.5} aria-hidden="true" />
        </>
      )}
    </Base.TreeItemCheckbox>
  );
}

function TreeGroup({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TreeGroup>>) {
  return <Base.TreeGroup className={cn("flex flex-col gap-px", className)} {...props} />;
}

const TreeItems = Base.TreeItems;
const createTreeController = Base.createTreeController;
const visibleTreeRows = Base.visibleTreeRows;
const treeFromPaths = Base.treeFromPaths;

export type { TreeController, TreeItemData, TreeMode, TreeValue, TreeValueChangeReason } from "@ui-sdk/react/tree";

export { Tree, TreeItem, TreeItemLabel, TreeItemIndicator, TreeItemCheckbox, TreeGroup, TreeItems, createTreeController, visibleTreeRows, treeFromPaths };
