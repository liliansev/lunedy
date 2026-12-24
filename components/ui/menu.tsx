"use client";

import type * as React from "react";
import { useMemo, useRef } from "react";
import * as Base from "@ui-sdk/react/menu";
import { cn } from "cn";
import { CheckIcon, ChevronRightIcon } from "lucide-react";

import { renduClonable } from "@/components/ui/rendu";

// Menus « … » : liste flottante aux coins de 14 px, éléments de 38 px avec une icône chacun, actions destructrices
// (`destructive`) en erreur et en dernier. Élément atteint (souris ou flèches) : fond Survol et icône en encre (jaune
// en sombre) ; au clavier, en plus, l'anneau vers l'intérieur (règle de base de globals.css, d'où l'absence
// d'outline-none). `modal` reste à "pointer" : un menu d'en-tête ne bloque pas le défilement.

// Entrée et sortie des listes flottantes (menus, listes, fenêtres ancrées) : fondu, léger zoom et glissement depuis l'ancre.
export const APPARITION_FLOTTANTE =
  "origin-(--transform-origin) transition-[opacity,scale,translate] duration-100 ease-fil data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[side=bottom]:data-[starting-style]:-translate-y-2 data-[side=top]:data-[starting-style]:translate-y-2 data-[side=left]:data-[starting-style]:translate-x-2 data-[side=right]:data-[starting-style]:-translate-x-2 motion-reduce:transition-none";

// Boîte des listes flottantes : carte Popover cernée d'un filet, ombre flottante, 5 px de marge intérieure.
export const CONTENU_FLOTTANT = "rounded-xl border border-line bg-popover p-[5px] text-popover-foreground shadow-flottant outline-none";

// Élément de liste flottante (menu, select) : 38 px, icône de 16 px en encre 3, atteint sur Survol, icône à l'encre
// (2026-12-10 : en accent, la même icône semblait une autre, « pourquoi on a 2 icônes différentes »).
// Sans icône dans un menu qui en a (MenuItemIcon), le texte s'aligne sur celui des autres.
export const ELEMENT_LISTE =
  "anneau-dedans relative flex min-h-[38px] cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink select-none transition-colors duration-150 ease-fil data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[pending]:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-3 [&_svg:not([class*='size-'])]:size-4 focus:bg-hover data-[highlighted]:bg-hover focus:[&_svg]:text-ink data-[highlighted]:[&_svg]:text-ink";

// Raccourci affiché au bout d'un élément : mono 12 px (voix Caption, plus de 11 px hors de l'échelle depuis le
// 2026-11-13), encre 3. Caché au doigt (2026-12-16) : « ⌥↑ » ne dit rien à qui n'a pas de clavier.
export const RACCOURCI = "ml-auto pl-3 font-mono text-xs tracking-[0.04em] text-ink-3 pointer-coarse:hidden";

// Le raccourci qu'un élément dessine de lui-même (prop `shortcut`) : même règle au doigt.
const SANS_RACCOURCI_AU_DOIGT = "pointer-coarse:[&>[data-slot=menu-shortcut]]:hidden";

const ALIGNEMENT = "in-data-[has-icons]:not-data-[has-icon]:pl-9";

const DESTRUCTIF =
  "data-[destructive]:text-error data-[destructive]:[&_svg]:text-error data-[destructive]:focus:bg-error-soft data-[destructive]:data-[highlighted]:bg-error-soft data-[destructive]:focus:[&_svg]:text-error data-[destructive]:data-[highlighted]:[&_svg]:text-error";

const SOUS_CONTENU = "max-h-(--available-height) overflow-x-hidden overflow-y-auto";

function Menu({ pendingAnnouncement = "Chargement", ...props }: React.ComponentProps<typeof Base.Menu>) {
  return <Base.Menu pendingAnnouncement={pendingAnnouncement} {...props} />;
}

function MenuTrigger({ render, ...props }: React.ComponentProps<typeof Base.MenuTrigger>) {
  return <Base.MenuTrigger render={renduClonable(render)} {...props} />;
}

function MenuContextTrigger(props: React.ComponentProps<typeof Base.MenuContextTrigger>) {
  return <Base.MenuContextTrigger {...props} />;
}

type ContenuProps = Omit<React.ComponentProps<typeof Base.MenuContent>, "className"> & { className?: string };

function MenuContent({ side = "bottom", align = "start", sideOffset = 4, className, ...props }: ContenuProps) {
  return (
    <Base.MenuContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn("w-(--anchor-width) min-w-32", SOUS_CONTENU, CONTENU_FLOTTANT, APPARITION_FLOTTANTE, className)}
      {...props}
    />
  );
}

// Menu ouvert à l'endroit du clic : `ancre` va à `MenuContent`, `surDeclencheur` au déclencheur. Le point est gardé par
// rapport au déclencheur, pour suivre la page si elle défile ; ouvert au clavier, le menu se cale de nouveau sur le
// déclencheur.
export function useAncreAuClic() {
  const etat = useRef<{ el: HTMLElement; dx: number | null; dy: number | null } | null>(null);
  const ancre = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const courant = etat.current;
        if (!courant) return { x: 0, y: 0, width: 0, height: 0 };
        const r = courant.el.getBoundingClientRect();
        if (courant.dx === null || courant.dy === null) return { x: r.x, y: r.y, width: r.width, height: r.height };
        return { x: r.x + courant.dx, y: r.y + courant.dy, width: 0, height: 0 };
      },
    }),
    [],
  );
  const surDeclencheur = useMemo(
    () => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        const r = event.currentTarget.getBoundingClientRect();
        etat.current = { el: event.currentTarget, dx: event.clientX - r.x, dy: event.clientY - r.y };
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        etat.current = { el: event.currentTarget, dx: null, dy: null };
      },
    }),
    [],
  );
  return { ancre, surDeclencheur };
}

function MenuSubContent({ side = "right", align = "start", sideOffset = 0, className, ...props }: ContenuProps) {
  return (
    <Base.MenuSubContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn("w-auto min-w-40", SOUS_CONTENU, CONTENU_FLOTTANT, APPARITION_FLOTTANTE, className)}
      {...props}
    />
  );
}

type ElementProps = Omit<React.ComponentProps<typeof Base.MenuItem>, "className"> & { className?: string };

// Lien : render={<Link href="…" />} (ou <a>) ; Entrée suit le lien comme un clic. `onSelect`, jamais `onClick` :
// Entrée et Espace ne produisent pas de clic.
function MenuItem({ className, render, ...props }: ElementProps) {
  return <Base.MenuItem render={renduClonable(render)} className={cn(ELEMENT_LISTE, ALIGNEMENT, DESTRUCTIF, SANS_RACCOURCI_AU_DOIGT, className)} {...props} />;
}

function MenuShortcut({ className, ...props }: Omit<React.ComponentProps<typeof Base.MenuShortcut>, "className"> & { className?: string }) {
  return <Base.MenuShortcut className={cn(RACCOURCI, className)} {...props} />;
}

function MenuItemIcon(props: React.ComponentProps<typeof Base.MenuItemIcon>) {
  return <Base.MenuItemIcon {...props} />;
}

// Coche des cases et des radios : à droite, dans la marge de 36 px réservée par l'élément.
function Coche() {
  return (
    <span className="pointer-events-none absolute right-2.5 flex items-center justify-center">
      <Base.MenuItemIndicator>
        <CheckIcon strokeWidth={1.75} aria-hidden="true" />
      </Base.MenuItemIndicator>
    </span>
  );
}

type CaseProps = Omit<React.ComponentProps<typeof Base.MenuCheckboxItem>, "className"> & { className?: string };

function MenuCheckboxItem({ className, children, ...props }: CaseProps) {
  return (
    <Base.MenuCheckboxItem className={cn(ELEMENT_LISTE, ALIGNEMENT, "pr-9", className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <Coche />
        </>
      )}
    </Base.MenuCheckboxItem>
  );
}

function MenuRadioGroup<T extends string = string>(props: React.ComponentProps<typeof Base.MenuRadioGroup<T>>) {
  return <Base.MenuRadioGroup<T> {...props} />;
}

type RadioProps = Omit<React.ComponentProps<typeof Base.MenuRadioItem>, "className"> & { className?: string };

function MenuRadioItem({ className, children, ...props }: RadioProps) {
  return (
    <Base.MenuRadioItem className={cn(ELEMENT_LISTE, ALIGNEMENT, "pr-9", className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <Coche />
        </>
      )}
    </Base.MenuRadioItem>
  );
}

function MenuGroup(props: React.ComponentProps<typeof Base.MenuGroup>) {
  return <Base.MenuGroup {...props} />;
}

function MenuGroupLabel({ className, ...props }: Omit<React.ComponentProps<typeof Base.MenuGroupLabel>, "className"> & { className?: string }) {
  return <Base.MenuGroupLabel className={cn("px-2.5 pt-2 pb-1 text-xs font-medium text-ink-3 in-data-[has-icons]:pl-9", className)} {...props} />;
}

function MenuSeparator({ className, ...props }: Omit<React.ComponentProps<typeof Base.MenuSeparator>, "className"> & { className?: string }) {
  return <Base.MenuSeparator className={cn("-mx-[5px] my-[5px] h-px bg-line", className)} {...props} />;
}

function MenuSub(props: React.ComponentProps<typeof Base.MenuSub>) {
  return <Base.MenuSub {...props} />;
}

type SousDeclencheurProps = Omit<React.ComponentProps<typeof Base.MenuSubTrigger>, "className"> & { className?: string };

function MenuSubTrigger({ className, children, ...props }: SousDeclencheurProps) {
  return (
    <Base.MenuSubTrigger className={cn(ELEMENT_LISTE, ALIGNEMENT, "data-[open]:bg-hover", className)} {...props}>
      {(etat) => (
        <>
          {typeof children === "function" ? children(etat) : children}
          <ChevronRightIcon className="ml-auto" strokeWidth={1.75} aria-hidden="true" />
        </>
      )}
    </Base.MenuSubTrigger>
  );
}

const MenuItems = Base.MenuItems;
const MenuItemIndicator = Base.MenuItemIndicator;
const createMenuController = Base.createMenuController;

export type {
  MenuActionDetails,
  MenuCheckedChangeDetails,
  MenuController,
  MenuData,
  MenuDataItem,
  MenuOpenChangeReason,
  MenuValueChangeDetails,
} from "@ui-sdk/react/menu";

export {
  Menu,
  MenuTrigger,
  MenuContextTrigger,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuShortcut,
  MenuCheckboxItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuGroup,
  MenuGroupLabel,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
  MenuSubContent,
  MenuItems,
  createMenuController,
};
