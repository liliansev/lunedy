"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/autocomplete";
import { cn } from "cn";
import { ChevronDownIcon, XIcon } from "lucide-react";

import { annonceListe } from "@/components/ui/annonces";
import { APPARITION_FLOTTANTE, CONTENU_FLOTTANT } from "@/components/ui/menu";
import { BOUTON_DANS_CHAMP, OPTION } from "@/components/ui/select";

// Texte libre avec suggestions (recherche, adresse) : la valeur est le texte tapé, la liste ne fait qu'aider. Même dessin
// que le Combobox : champ, liste flottante, suggestion atteinte sur Survol avec l'anneau vers l'intérieur (le focus
// reste dans le champ). Champ, déclencheur et croix sont frères : dans un InputGroup, le champ perd son cadre.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function Autocomplete(props: React.ComponentProps<typeof Base.Autocomplete>) {
  return <Base.Autocomplete {...props} announcement={props.announcement ?? annonceListe} />;
}

function AutocompleteLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteLabel>>) {
  return <Base.AutocompleteLabel className={cn("text-sm leading-snug font-medium text-ink data-[disabled]:opacity-50", className)} {...props} />;
}

function AutocompleteInput({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteInput>>) {
  return (
    <Base.AutocompleteInput
      className={cn(
        "h-(--h-controle) w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 text-base text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil outline-none placeholder:text-indicatif hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error",
        "in-data-[slot=input-group]:h-full in-data-[slot=input-group]:flex-1 in-data-[slot=input-group]:rounded-none in-data-[slot=input-group]:border-0 in-data-[slot=input-group]:bg-transparent in-data-[slot=input-group]:shadow-none in-data-[slot=input-group]:focus:shadow-none",
        className,
      )}
      {...props}
    />
  );
}

function AutocompleteTrigger({
  className,
  children,
  "aria-label": nom = "Afficher les suggestions",
  ...props
}: AvecClasse<React.ComponentProps<typeof Base.AutocompleteTrigger>>) {
  return (
    <Base.AutocompleteTrigger
      aria-label={nom}
      className={cn(BOUTON_DANS_CHAMP, "group-has-[[data-slot=autocomplete-clear]]/input-group:hidden", className)}
      {...props}
    >
      {children ?? <ChevronDownIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.AutocompleteTrigger>
  );
}

function AutocompleteClear({ className, children, "aria-label": nom = "Effacer", ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteClear>>) {
  return (
    <Base.AutocompleteClear aria-label={nom} className={cn(BOUTON_DANS_CHAMP, className)} {...props}>
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.AutocompleteClear>
  );
}

function AutocompleteContent({
  side = "bottom",
  align = "start",
  sideOffset = 6,
  className,
  ...props
}: AvecClasse<React.ComponentProps<typeof Base.AutocompleteContent>>) {
  return (
    <Base.AutocompleteContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "group/autocomplete-content flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-48 flex-col overflow-hidden p-0 [--hauteur-liste:var(--available-height)]",
        CONTENU_FLOTTANT,
        APPARITION_FLOTTANTE,
        className,
      )}
      {...props}
    />
  );
}

function AutocompleteList({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteList>>) {
  return (
    <Base.AutocompleteList
      className={cn(
        "max-h-[min(--spacing(60),var(--hauteur-liste,100dvh))] min-h-0 scroll-py-1 overflow-y-auto overscroll-contain p-[5px] group-has-[[data-slot=autocomplete-empty][data-empty]]/autocomplete-content:p-0",
        className,
      )}
      {...props}
    />
  );
}

function AutocompleteItem({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteItem>>) {
  return <Base.AutocompleteItem className={cn(OPTION, "pr-2", className)} {...props} />;
}

function AutocompleteItemText({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteItemText>>) {
  return (
    <Base.AutocompleteItemText className={cn("min-w-0 truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit", className)} {...props} />
  );
}

function AutocompleteGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteGroupLabel>>) {
  return <Base.AutocompleteGroupLabel className={cn("surtitre px-2 pt-2 pb-1", className)} {...props} />;
}

function AutocompleteSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteSeparator>>) {
  return <Base.AutocompleteSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

function AutocompleteEmpty({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteEmpty>>) {
  return (
    <Base.AutocompleteEmpty className={cn("texte-meta hidden w-full px-3 py-3 text-ink-3 data-[empty]:flex data-[loading]:flex", className)} {...props}>
      {children ?? ((etat) => (etat.loading ? "Chargement…" : "Aucune suggestion"))}
    </Base.AutocompleteEmpty>
  );
}

function AutocompleteStatus({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.AutocompleteStatus>>) {
  return <Base.AutocompleteStatus className={cn("texte-meta px-3 py-3 text-ink-3 empty:hidden", className)} {...props} />;
}

const AutocompleteGroup = Base.AutocompleteGroup;
const AutocompleteItemIcon = Base.AutocompleteItemIcon;
const AutocompleteItems = Base.AutocompleteItems;
const createAutocompleteController = Base.createAutocompleteController;

export type { AutocompleteController, AutocompleteSubmitDetails, AutocompleteValueChangeReason, ListData, SearchFilter } from "@ui-sdk/react/autocomplete";

export {
  Autocomplete,
  AutocompleteLabel,
  AutocompleteInput,
  AutocompleteTrigger,
  AutocompleteClear,
  AutocompleteContent,
  AutocompleteList,
  AutocompleteItem,
  AutocompleteItemText,
  AutocompleteItemIcon,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteSeparator,
  AutocompleteEmpty,
  AutocompleteStatus,
  AutocompleteItems,
  createAutocompleteController,
};
