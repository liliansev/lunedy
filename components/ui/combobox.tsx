"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/combobox";
import { cn } from "cn";
import { ChevronDownIcon, LoaderCircleIcon, PlusIcon, XIcon } from "lucide-react";

import { ANNONCE_ATTENTE, annonceListe } from "@/components/ui/annonces";
import { APPARITION_FLOTTANTE, CONTENU_FLOTTANT } from "@/components/ui/menu";
import { BOUTON_DANS_CHAMP, CocheOption, OPTION } from "@/components/ui/select";
import { guillemets } from "@/lib/typographie";

// Liste filtrée : champ dessiné comme un champ, ou boîte de 42 px minimum avec les puces choisies et le champ
// (ComboboxChips) ; liste flottante filtrée à chaque frappe, flèches et Entrée pour choisir, retour arrière pour
// retirer la dernière puce. Le focus reste dans le champ : l'option atteinte porte l'anneau vers l'intérieur en plus du
// fond Survol. Champ, déclencheur et bouton d'effacement sont des frères : posés dans un InputGroup, le champ perd son
// cadre (le groupe le porte) et la croix remplace le chevron tant qu'il y a à effacer.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function Combobox<T = string, Multiple extends boolean | undefined = false>(props: Base.ComboboxProps<T, Multiple>) {
  return <Base.Combobox<T, Multiple> {...props} announcement={props.announcement ?? annonceListe} pendingAnnouncement={props.pendingAnnouncement ?? ANNONCE_ATTENTE} />;
}

function ComboboxLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxLabel>>) {
  return <Base.ComboboxLabel className={cn("text-sm leading-snug font-medium text-ink data-[disabled]:opacity-50", className)} {...props} />;
}

// Seul : un champ (contour, halo au focus). Dans un InputGroup, dans ComboboxChips : sans cadre, le parent le porte.
function ComboboxInput({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxInput>>) {
  return (
    <Base.ComboboxInput
      className={cn(
        "h-(--h-controle) w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 text-(length:--texte-controle) text-ink shadow-(--ombre-controle) transition-[border-color,box-shadow] duration-150 ease-fil outline-none placeholder:text-indicatif hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error",
        "in-data-[slot=input-group]:h-full in-data-[slot=input-group]:flex-1 in-data-[slot=input-group]:rounded-none in-data-[slot=input-group]:border-0 in-data-[slot=input-group]:bg-transparent in-data-[slot=input-group]:shadow-none in-data-[slot=input-group]:focus:shadow-none",
        "in-data-[slot=combobox-chips]:h-[30px] in-data-[slot=combobox-chips]:w-auto in-data-[slot=combobox-chips]:min-w-[90px] in-data-[slot=combobox-chips]:flex-1 in-data-[slot=combobox-chips]:rounded-none in-data-[slot=combobox-chips]:border-0 in-data-[slot=combobox-chips]:bg-transparent in-data-[slot=combobox-chips]:px-1 in-data-[slot=combobox-chips]:shadow-none in-data-[slot=combobox-chips]:focus:shadow-none",
        className,
      )}
      {...props}
    />
  );
}

// Chevron qui ouvre la liste ; masqué dans un InputGroup tant que la croix d'effacement est là.
function ComboboxTrigger({ className, children, "aria-label": nom = "Afficher les choix", ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxTrigger>>) {
  return (
    <Base.ComboboxTrigger
      aria-label={nom}
      className={cn(BOUTON_DANS_CHAMP, "group-has-[[data-slot=combobox-clear]]/input-group:hidden", className)}
      {...props}
    >
      {children ?? <ChevronDownIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.ComboboxTrigger>
  );
}

function ComboboxClear({ className, children, "aria-label": nom = "Effacer la sélection", ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxClear>>) {
  return (
    <Base.ComboboxClear aria-label={nom} className={cn(BOUTON_DANS_CHAMP, className)} {...props}>
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.ComboboxClear>
  );
}

function ComboboxContent({ side = "bottom", align = "start", sideOffset = 6, className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxContent>>) {
  return (
    <Base.ComboboxContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "group/combobox-content flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-48 flex-col overflow-hidden p-0 [--hauteur-liste:var(--available-height)] *:data-[slot=combobox-input]:m-[5px] *:data-[slot=combobox-input]:mb-0 *:data-[slot=combobox-input]:w-auto *:data-[slot=input-group]:m-[5px] *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:w-auto",
        CONTENU_FLOTTANT,
        APPARITION_FLOTTANTE,
        className,
      )}
      {...props}
    />
  );
}

function ComboboxList({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxList>>) {
  return (
    <Base.ComboboxList
      className={cn(
        "max-h-[min(--spacing(60),var(--hauteur-liste,100dvh))] min-h-0 scroll-py-1 overflow-y-auto overscroll-contain p-[5px] group-has-[[data-slot=combobox-empty][data-empty]]/combobox-content:p-0",
        className,
      )}
      {...props}
    />
  );
}

function ComboboxItem<T = string>({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxItem<T>>>) {
  return (
    <Base.ComboboxItem<T> className={cn(OPTION, className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <CocheOption indicateur={Base.ComboboxItemIndicator} />
        </>
      )}
    </Base.ComboboxItem>
  );
}

// Texte de l'option, avec ce qui correspond à la frappe en gras.
function ComboboxItemText({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxItemText>>) {
  return <Base.ComboboxItemText className={cn("min-w-0 truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit", className)} {...props} />;
}

function ComboboxGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxGroupLabel>>) {
  return <Base.ComboboxGroupLabel className={cn("surtitre px-2 pt-2 pb-1", className)} {...props} />;
}

function ComboboxSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxSeparator>>) {
  return <Base.ComboboxSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

// Hors de ComboboxList, dans ComboboxContent ; affiché seulement quand rien ne correspond.
function ComboboxEmpty({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxEmpty>>) {
  return (
    <Base.ComboboxEmpty className={cn("texte-meta hidden w-full px-3 py-3 text-ink-3 data-[empty]:flex data-[loading]:flex", className)} {...props}>
      {children ?? ((etat) => (etat.loading ? "Chargement…" : "Aucun résultat"))}
    </Base.ComboboxEmpty>
  );
}

function ComboboxStatus({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxStatus>>) {
  return <Base.ComboboxStatus className={cn("texte-meta px-3 py-3 text-ink-3 empty:hidden", className)} {...props} />;
}

function ComboboxSelectAll({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxSelectAll>>) {
  return (
    <Base.ComboboxSelectAll className={cn(OPTION, className)} {...props}>
      {children ?? "Tout sélectionner"}
    </Base.ComboboxSelectAll>
  );
}

// Option « Créer « … » », au bout de la liste ; texte par défaut en français, attente et erreur comprises.
function ComboboxCreate({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxCreate>>) {
  return (
    <Base.ComboboxCreate className={cn(OPTION, "data-[pending]:opacity-60", className)} {...props}>
      {children ??
        ((etat) =>
          etat.pending ? (
            <>
              <LoaderCircleIcon className="animate-spin" strokeWidth={1.75} aria-hidden="true" />
              Création de {guillemets(etat.query)}…
            </>
          ) : (
            <>
              <PlusIcon strokeWidth={1.75} aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate">Créer {guillemets(etat.query)}</span>
                {etat.error ? <span className="texte-meta text-error">{etat.error instanceof Error ? etat.error.message : String(etat.error)}</span> : null}
              </span>
            </>
          ))}
    </Base.ComboboxCreate>
  );
}

// Boîte des puces et du champ (choix multiple), dessinée comme un champ.
function ComboboxChips({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxChips>>) {
  return (
    <Base.ComboboxChips
      className={cn(
        "flex min-h-[42px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-controle border border-control-line bg-surface bg-clip-padding px-2 py-[5px] text-base shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil hover:border-ink-3 focus-within:border-primary focus-within:shadow-[0_0_0_3px_var(--focus-ring)] has-aria-invalid:border-error has-aria-invalid:shadow-[0_0_0_3px_color-mix(in_srgb,var(--error)_22%,transparent)] data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

// Puce d'une valeur choisie, avec son bouton de retrait (nommé « Retirer « … » »), sauf combobox désactivée.
function ComboboxChip<T = string>({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxChip<T>>>) {
  return (
    <Base.ComboboxChip<T>
      className={cn(
        "flex h-[26px] w-fit max-w-full items-center justify-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-medium whitespace-nowrap text-ink data-[disabled]:opacity-50 has-[[data-slot=combobox-chip-remove]]:pr-1",
        className,
      )}
      {...props}
    >
      {(etat) => (
        <>
          <span className="min-w-0 truncate">{typeof children === "function" ? children(etat) : (children ?? etat.label)}</span>
          {etat.disabled ? null : (
            <Base.ComboboxChipRemove
              aria-label={`Retirer ${guillemets(etat.label)}`}
              className="cible-tactile relative -ml-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 ease-fil hover:bg-hover hover:text-ink [&_svg]:size-3"
            >
              <XIcon className="pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
            </Base.ComboboxChipRemove>
          )}
        </>
      )}
    </Base.ComboboxChip>
  );
}

function ComboboxChipsOverflow({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ComboboxChipsOverflow>>) {
  return (
    <Base.ComboboxChipsOverflow className={cn("texte-meta px-1 text-ink-3", className)} {...props}>
      {children ?? ((etat) => `+${etat.count}`)}
    </Base.ComboboxChipsOverflow>
  );
}

const ComboboxValue = Base.ComboboxValue;
const ComboboxValueIcon = Base.ComboboxValueIcon;
const ComboboxGroup = Base.ComboboxGroup;
const ComboboxItemIcon = Base.ComboboxItemIcon;
const ComboboxItemIndicator = Base.ComboboxItemIndicator;
const ComboboxItems = Base.ComboboxItems;
const createComboboxController = Base.createComboboxController;

export type { ComboboxController, ComboboxOpenChangeReason, ComboboxValueChangeReason, ListData, ListFilter } from "@ui-sdk/react/combobox";

export {
  Combobox,
  ComboboxLabel,
  ComboboxInput,
  ComboboxTrigger,
  ComboboxClear,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxItemText,
  ComboboxItemIcon,
  ComboboxItemIndicator,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxSeparator,
  ComboboxEmpty,
  ComboboxStatus,
  ComboboxSelectAll,
  ComboboxCreate,
  ComboboxChips,
  ComboboxChip,
  ComboboxChipsOverflow,
  ComboboxValue,
  ComboboxValueIcon,
  ComboboxItems,
  createComboboxController,
};
