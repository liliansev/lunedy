"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/command";
import { cn } from "cn";
import { SearchIcon } from "lucide-react";

import { ANNONCE_ATTENTE, annonceListe } from "@/components/ui/annonces";
import { RACCOURCI } from "@/components/ui/menu";

// Liste de commandes à filtrer (recherche ⌘K, « Déplacer vers… ») : champ de 16 px avec la loupe, commandes de 40 px avec
// icône, commande atteinte sur fond Survol, icône en accent. Le focus reste dans le champ (aria-activedescendant) :
// la commande atteinte porte l'anneau vers l'intérieur en plus du fond Survol, qui seul ne se distingue pas de la carte.
// En palette : dans une fenêtre (components/ui/dialog), avec un titre, `onAction` qui ferme la fenêtre.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function Command({ className, announcement = annonceListe, pendingAnnouncement = ANNONCE_ATTENTE, ...props }: AvecClasse<React.ComponentProps<typeof Base.Command>>) {
  return (
    <Base.Command
      announcement={announcement}
      pendingAnnouncement={pendingAnnouncement}
      className={cn("flex size-full flex-col overflow-hidden rounded-xl bg-popover p-[5px] text-popover-foreground", className)}
      {...props}
    />
  );
}

// Champ dans un cadre de champ, loupe à gauche. Le nommer (aria-label) : son texte indicatif ne suffit pas.
function CommandInput({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandInput>>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="mb-[5px] flex h-10 shrink-0 items-center gap-2 rounded-controle border border-control-line bg-surface pl-2.5 text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil hover:border-ink-3 has-[input:focus]:border-primary has-[input:focus]:shadow-[0_0_0_3px_var(--focus-ring)]"
    >
      <SearchIcon className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      <Base.CommandInput
        className={cn("h-full w-full min-w-0 bg-transparent pr-2 text-base outline-hidden placeholder:text-indicatif disabled:cursor-not-allowed disabled:opacity-50", className)}
        {...props}
      />
    </div>
  );
}

// Nom de la liste : `aria-label`, « Résultats » par défaut.
// Bêta UI SDK : la liste est nommée par aria-labelledby vers le champ, c'est-à-dire par le texte tapé, et cet attribut
// l'emporte sur aria-label ; le nom passe donc par un texte caché que vise notre propre aria-labelledby.
function CommandList({ className, "aria-label": nom = "Résultats", "aria-labelledby": nommePar, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandList>>) {
  const id = React.useId();
  return (
    <>
      {nommePar ? null : (
        <span id={id} hidden>
          {nom}
        </span>
      )}
      <Base.CommandList
        aria-labelledby={nommePar ?? id}
        className={cn("max-h-60 min-h-0 scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none", className)}
        {...props}
      />
    </>
  );
}

// Hors de CommandList (la liste n'a que des commandes et des groupes). Toujours dans la page (région annoncée), vide tant
// qu'une commande correspond : sans marge alors.
function CommandEmpty({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandEmpty>>) {
  return (
    <Base.CommandEmpty className={cn("texte-meta px-2 py-3 text-ink-3 empty:p-0", className)} {...props}>
      {children ?? ((etat) => (etat.empty ? (etat.loading ? "Chargement…" : "Aucun résultat") : null))}
    </Base.CommandEmpty>
  );
}

function CommandStatus({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandStatus>>) {
  return <Base.CommandStatus className={cn("texte-meta px-2 py-3 text-ink-3 empty:p-0", className)} {...props} />;
}

function CommandGroup({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandGroup>>) {
  return <Base.CommandGroup className={cn("overflow-hidden text-ink", className)} {...props} />;
}

function CommandGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandGroupLabel>>) {
  return <Base.CommandGroupLabel className={cn("px-2 pt-2 pb-1 text-xs font-medium text-ink-3", className)} {...props} />;
}

function CommandSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandSeparator>>) {
  return <Base.CommandSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

// `onSelect`, ou `onAction` sur Command : Entrée et le clic passent tous deux par là.
function CommandItem({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandItem>>) {
  return (
    <Base.CommandItem
      className={cn(
        "relative flex min-h-10 cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-ink outline-hidden select-none transition-[background-color,box-shadow] duration-150 ease-fil data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-hover data-[highlighted]:shadow-[inset_0_0_0_2px_var(--anneau)] data-[pending]:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-3 [&_svg:not([class*='size-'])]:size-4 data-[highlighted]:[&_svg]:text-ink in-data-[has-icons]:not-data-[has-icon]:pl-[34px]",
        className,
      )}
      {...props}
    />
  );
}

function CommandItemText({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandItemText>>) {
  return <Base.CommandItemText className={cn("min-w-0 truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-inherit", className)} {...props} />;
}

// Dans une commande qui a `shortcut` : affiche ses touches (⌘K sur Apple, Ctrl+K ailleurs).
function CommandShortcut({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.CommandShortcut>>) {
  return <Base.CommandShortcut className={cn(RACCOURCI, className)} {...props} />;
}

const CommandItemIcon = Base.CommandItemIcon;
const CommandPage = Base.CommandPage;
const CommandItems = Base.CommandItems;
const createCommandController = Base.createCommandController;

export type { CommandActionDetails, CommandController, CommandData, CommandValueChangeDetails } from "@ui-sdk/react/command";

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandStatus,
  CommandGroup,
  CommandGroupLabel,
  CommandSeparator,
  CommandItem,
  CommandItemText,
  CommandItemIcon,
  CommandShortcut,
  CommandPage,
  CommandItems,
  createCommandController,
};
