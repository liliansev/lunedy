"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/select";
import { cn } from "cn";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";

import { annonceListe } from "@/components/ui/annonces";
import { APPARITION_FLOTTANTE, CONTENU_FLOTTANT } from "@/components/ui/menu";

// Liste déroulante : le déclencheur est dessiné comme un champ (carte blanche, 40 px, coins de 12 px, contour de
// contrôle, ombre posée, 16 px), chevron en encre 3 ; focus au clavier et liste ouverte : contour encre (jaune en
// sombre) et halo jaune de 3 px. Liste flottante des menus, au moins aussi large que le déclencheur, coche à droite de
// l'option choisie. Avec SelectInput, la recherche reste en haut et seule la liste défile.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

// Option des listes à choix (select, combobox, listbox) : 40 px, coche à droite. Le focus reste dans la liste ou le
// champ : l'option atteinte porte l'anneau vers l'intérieur en plus du fond Survol, qui seul ne se distingue pas de la
// carte (constat NOUVEAU-F-4).
export const OPTION =
  "relative flex min-h-10 w-full cursor-default items-center gap-2.5 rounded-md py-1.5 pr-8 pl-2 text-sm text-ink outline-hidden select-none transition-[background-color,box-shadow] duration-150 ease-fil data-[highlighted]:bg-hover data-[highlighted]:shadow-[inset_0_0_0_2px_var(--anneau)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-3 [&_svg:not([class*='size-'])]:size-4 data-[highlighted]:[&_svg]:text-ink in-data-[has-icons]:not-data-[has-icon]:pl-[34px]";

// Coche de l'option choisie, à droite.
export function CocheOption({ indicateur: Indicateur }: { indicateur: React.ElementType }) {
  return (
    <Indicateur className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
      <CheckIcon className="pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
    </Indicateur>
  );
}

// Bouton d'icône posé dans un champ (effacer, ouvrir) : fantôme, 24 px.
export const BOUTON_DANS_CHAMP =
  "relative inline-flex size-6 shrink-0 items-center justify-center rounded-[calc(var(--radius)-3px)] text-ink-3 transition-colors duration-150 ease-fil hover:bg-hover hover:text-ink data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4";

function Select<T = string, Multiple extends boolean | undefined = false>(props: Base.SelectProps<T, Multiple>) {
  return <Base.Select<T, Multiple> {...props} announcement={props.announcement ?? annonceListe} />;
}

function SelectLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectLabel>>) {
  return <Base.SelectLabel className={cn("text-sm leading-snug font-medium text-ink data-[disabled]:opacity-50", className)} {...props} />;
}

// Déclencheur : un champ au repos ; au survol, le même gris que le bouton à contour en plus du contour foncé.
function SelectTrigger({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectTrigger>>) {
  return (
    <Base.SelectTrigger
      className={cn(
        "flex h-(--h-controle) w-full min-w-0 items-center justify-between gap-2 rounded-controle border border-control-line bg-surface px-3 text-left text-(length:--texte-controle) text-ink shadow-(--ombre-controle) transition-[background-color,border-color,box-shadow] duration-150 ease-fil select-none hover:border-ink-3 not-data-[disabled]:hover:bg-survol-contour focus-visible:outline-none focus-clavier:border-primary focus-clavier:shadow-[0_0_0_3px_var(--focus-ring)] data-[open]:border-primary data-[open]:shadow-[0_0_0_3px_var(--focus-ring)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 aria-invalid:border-error aria-invalid:shadow-[0_0_0_3px_color-mix(in_srgb,var(--error)_22%,transparent)] [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <ChevronDownIcon className="pointer-events-none shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        </>
      )}
    </Base.SelectTrigger>
  );
}

function SelectValue({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectValue>>) {
  return <Base.SelectValue className={cn("min-w-0 flex-1 truncate data-[placeholder]:text-indicatif", className)} {...props} />;
}

function SelectValueIcon(props: React.ComponentProps<typeof Base.SelectValueIcon>) {
  return <Base.SelectValueIcon {...props} />;
}

// À côté du déclencheur, jamais dedans (un bouton ne contient pas de bouton).
function SelectClear({ className, children, "aria-label": nom = "Effacer la sélection", ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectClear>>) {
  return (
    <Base.SelectClear aria-label={nom} className={cn(BOUTON_DANS_CHAMP, className)} {...props}>
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.SelectClear>
  );
}

function SelectContent({ side = "bottom", align = "start", sideOffset = 6, className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectContent>>) {
  return (
    <Base.SelectContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "max-h-(--available-height) max-w-(--available-width) min-w-(--anchor-width) overflow-x-hidden overflow-y-auto overscroll-contain has-[[data-slot=select-input]]:flex has-[[data-slot=select-input]]:flex-col has-[[data-slot=select-input]]:overflow-hidden",
        CONTENU_FLOTTANT,
        APPARITION_FLOTTANTE,
        className,
      )}
      {...props}
    />
  );
}

function SelectList({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectList>>) {
  return <Base.SelectList className={cn("min-h-0 flex-1 scroll-py-1 overflow-y-auto overscroll-contain", className)} {...props} />;
}

// Recherche en haut de la liste ; son nom par aria-label.
function SelectInput({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectInput>>) {
  return (
    <Base.SelectInput
      className={cn(
        "mb-[5px] h-(--h-controle) w-full shrink-0 rounded-md border border-control-line bg-surface px-3 text-(length:--texte-controle) text-ink outline-none placeholder:text-indicatif focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)]",
        className,
      )}
      {...props}
    />
  );
}

function SelectItem<T = string>({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectItem<T>>>) {
  return (
    <Base.SelectItem<T> className={cn(OPTION, "data-[selected]:font-medium", className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <CocheOption indicateur={Base.SelectItemIndicator} />
        </>
      )}
    </Base.SelectItem>
  );
}

function SelectItemText({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectItemText>>) {
  return <Base.SelectItemText className={cn("min-w-0 truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit", className)} {...props} />;
}

function SelectGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectGroupLabel>>) {
  return <Base.SelectGroupLabel className={cn("surtitre px-2 pt-2 pb-1", className)} {...props} />;
}

function SelectSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectSeparator>>) {
  return <Base.SelectSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

function SelectSelectAll({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectSelectAll>>) {
  return (
    <Base.SelectSelectAll className={cn(OPTION, className)} {...props}>
      {children ?? "Tout sélectionner"}
    </Base.SelectSelectAll>
  );
}

// Toujours dans la page tant que la liste est ouverte ; vide quand une option correspond.
function SelectEmpty({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectEmpty>>) {
  return (
    <Base.SelectEmpty className={cn("texte-meta px-2 py-3 text-ink-3 empty:hidden", className)} {...props}>
      {children ?? "Aucun résultat"}
    </Base.SelectEmpty>
  );
}

function SelectStatus({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.SelectStatus>>) {
  return <Base.SelectStatus className={cn("texte-meta px-2 py-3 text-ink-3 empty:hidden", className)} {...props} />;
}

const SelectGroup = Base.SelectGroup;
const SelectItemIcon = Base.SelectItemIcon;
const SelectItemIndicator = Base.SelectItemIndicator;
const SelectItems = Base.SelectItems;
const createSelectController = Base.createSelectController;

export type { ListData, ListFilter, SelectController, SelectOpenChangeReason, SelectValueChangeReason } from "@ui-sdk/react/select";

export {
  Select,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
  SelectClear,
  SelectContent,
  SelectList,
  SelectInput,
  SelectItem,
  SelectItemText,
  SelectItemIcon,
  SelectItemIndicator,
  SelectGroup,
  SelectGroupLabel,
  SelectSeparator,
  SelectSelectAll,
  SelectEmpty,
  SelectStatus,
  SelectItems,
  createSelectController,
};
