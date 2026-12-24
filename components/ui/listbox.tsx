"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/listbox";
import { cn } from "cn";

import { CocheOption, OPTION } from "@/components/ui/select";

// Liste de choix toujours visible (un ou plusieurs), sans fenêtre : carte de champ (contour de contrôle, coins de 12 px,
// ombre posée), options des listes flottantes avec la coche à droite. Focus réel sur l'option (pas de champ) : l'option
// atteinte porte l'anneau vers l'intérieur. La nommer (aria-label, ou FieldLabel dans un Field).

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

function Listbox<T = string, Multiple extends boolean | undefined = false>(props: Base.ListboxProps<T, Multiple> & { className?: string }) {
  return (
    <Base.Listbox<T, Multiple>
      {...props}
      className={cn(
        "flex flex-col gap-px overflow-y-auto overscroll-contain rounded-controle border border-control-line bg-surface p-[5px] text-ink shadow-pose outline-none data-[disabled]:opacity-50 data-[orientation=horizontal]:flex-row",
        props.className,
      )}
    />
  );
}

function ListboxItem<T = string>({ className, children, ...props }: AvecClasse<React.ComponentProps<typeof Base.ListboxItem<T>>>) {
  return (
    <Base.ListboxItem<T> className={cn(OPTION, "data-[selected]:font-medium", className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <CocheOption indicateur={Base.ListboxItemIndicator} />
        </>
      )}
    </Base.ListboxItem>
  );
}

function ListboxGroupLabel({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ListboxGroupLabel>>) {
  return <Base.ListboxGroupLabel className={cn("surtitre px-2 pt-2 pb-1", className)} {...props} />;
}

function ListboxSeparator({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.ListboxSeparator>>) {
  return <Base.ListboxSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

const ListboxGroup = Base.ListboxGroup;
const ListboxItemIcon = Base.ListboxItemIcon;
const ListboxItemIndicator = Base.ListboxItemIndicator;
const ListboxItems = Base.ListboxItems;
const createListboxController = Base.createListboxController;

export type { ListboxController, ListboxValueChangeReason, ListData } from "@ui-sdk/react/listbox";

export { Listbox, ListboxItem, ListboxItemIcon, ListboxItemIndicator, ListboxGroup, ListboxGroupLabel, ListboxSeparator, ListboxItems, createListboxController };
