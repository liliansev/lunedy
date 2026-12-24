"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/trigger-menu";
import { cn } from "cn";

import { ANNONCE_ATTENTE } from "@/components/ui/annonces";
import { APPARITION_FLOTTANTE, CONTENU_FLOTTANT } from "@/components/ui/menu";
import { OPTION } from "@/components/ui/select";

// Suggestions au curseur après « @ », « / » ou « # » (mentions dans les questions sous les leçons) : le champ est une
// zone de texte du projet, la liste flottante celle des menus, ouverte sous la ligne du curseur. Le focus reste dans
// le champ : la suggestion atteinte porte l'anneau vers l'intérieur. Dans un TokenInput, ne pas poser TriggerMenuInput.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function TriggerMenu<T = string>(props: React.ComponentProps<typeof Base.TriggerMenu<T>>) {
  return <Base.TriggerMenu<T> {...props} pendingAnnouncement={props.pendingAnnouncement ?? ANNONCE_ATTENTE} />;
}

// Zone de texte par défaut ; render={<input />} pour une seule ligne.
function TriggerMenuInput({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuInput>>) {
  return (
    <Base.TriggerMenuInput
      className={cn(
        "flex min-h-10 w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 py-2 text-base text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil outline-none placeholder:text-indicatif pointer-coarse:text-base hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error",
        className,
      )}
      {...props}
    />
  );
}

function TriggerMenuContent({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuContent>>) {
  return (
    <Base.TriggerMenuContent
      className={cn("max-h-[min(--spacing(60),var(--available-height))] w-64 max-w-(--available-width) overflow-y-auto overscroll-contain", CONTENU_FLOTTANT, APPARITION_FLOTTANTE, className)}
      {...props}
    />
  );
}

function TriggerMenuList({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuList>>) {
  return <Base.TriggerMenuList className={cn("scroll-py-1", className)} {...props} />;
}

function TriggerMenuItem<T = string>({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuItem<T>>>) {
  return <Base.TriggerMenuItem<T> className={cn(OPTION, "pr-2", className)} {...props} />;
}

function TriggerMenuGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuGroupLabel>>) {
  return <Base.TriggerMenuGroupLabel className={cn("surtitre px-2 pt-2 pb-1", className)} {...props} />;
}

function TriggerMenuSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuSeparator>>) {
  return <Base.TriggerMenuSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

// En la posant, la liste reste ouverte quand personne ne correspond.
function TriggerMenuEmpty({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuEmpty>>) {
  return (
    <Base.TriggerMenuEmpty className={cn("texte-meta hidden px-2 py-3 text-ink-3 data-[empty]:block data-[loading]:block", className)} {...props}>
      {children ?? ((etat) => (etat.loading ? "Chargement…" : "Aucun résultat"))}
    </Base.TriggerMenuEmpty>
  );
}

// Région annoncée : nombre de suggestions, en français, une fois la frappe arrêtée.
function TriggerMenuStatus({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuStatus>>) {
  return (
    <Base.TriggerMenuStatus className={cn("sr-only", className)} {...props}>
      {children ??
        ((etat) =>
          !etat.open
            ? ""
            : etat.loading
              ? "Chargement"
              : etat.count
                ? `${etat.count} suggestion${etat.count > 1 ? "s" : ""}, flèches pour choisir, Entrée pour insérer`
                : "Aucun résultat")}
    </Base.TriggerMenuStatus>
  );
}

function TriggerMenuHint({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.TriggerMenuHint>>) {
  return <Base.TriggerMenuHint className={cn("text-ink-3", className)} {...props} />;
}

const TriggerMenuGroup = Base.TriggerMenuGroup;
const TriggerMenuItemIcon = Base.TriggerMenuItemIcon;
const TriggerMenuItems = Base.TriggerMenuItems;
const createTriggerMenuController = Base.createTriggerMenuController;
const textFieldAdapter = Base.textFieldAdapter;

export type { TriggerDefinition, TriggerMenuController, TriggerMenuData, TriggerMenuDataItem, TriggerMenuSelectDetails } from "@ui-sdk/react/trigger-menu";

export {
  TriggerMenu,
  TriggerMenuInput,
  TriggerMenuContent,
  TriggerMenuList,
  TriggerMenuItem,
  TriggerMenuItemIcon,
  TriggerMenuGroup,
  TriggerMenuGroupLabel,
  TriggerMenuSeparator,
  TriggerMenuEmpty,
  TriggerMenuStatus,
  TriggerMenuHint,
  TriggerMenuItems,
  createTriggerMenuController,
  textFieldAdapter,
};
