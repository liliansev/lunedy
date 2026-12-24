"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { renduClonable } from "@/components/ui/rendu";
import { useEcarterToasts } from "@/components/ui/toast";

// Fenêtre : 560 px, coins de 22 px, ombre flottante, en-tête et pied fixes, corps qui défile, voile sombre flouté de 3
// px, posé par la racine (pas de partie Backdrop à écrire dans les écrans). Au téléphone (moins de 640 px) : ancrée en
// bas, pleine largeur, coins du haut seulement, posée sur le clavier (--keyboard-inset et --visual-viewport-height de
// UI SDK) : le pied et son action restent visibles pendant la saisie. Défaut du projet : rendue dans <body>
// (`container`), hors des <form> de la page et des thèmes locaux (`.dark` d'une scène). Une autre valeur de `container`
// la place ailleurs.

type SansClasseFonction<P> = Omit<P, "className"> & { className?: string };

const sAbonnerCorps = () => () => {};

// <body> une fois hydraté ; null pendant le rendu serveur et l'hydratation (rendu sur place, rien n'est ouvert).
export function useConteneurFenetre(container: Element | DocumentFragment | null | undefined) {
  const corps = React.useSyncExternalStore(
    sAbonnerCorps,
    () => document.body,
    () => null,
  );
  return container === undefined ? corps : container;
}

// Voile commun aux fenêtres et aux fenêtres d'alerte (le tiroir a le sien : son opacité suit le glissé).
export const VOILE_FENETRE =
  "fixed inset-0 isolate z-50 bg-voile-fenetre backdrop-blur-[3px] transition-opacity duration-150 motion-reduce:transition-none data-[starting-style]:opacity-0 data-[ending-style]:opacity-0";

// Placement commun aux fenêtres et aux fenêtres d'alerte : centrée sur ordinateur, ancrée en bas au téléphone.
// Entrée et sortie : fondu et léger zoom sur ordinateur, glissement de 1,5 rem vers le haut au téléphone.
export const PLACEMENT_FENETRE =
  "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-32px)] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-carte border border-line bg-surface text-sm text-ink shadow-flottant outline-none transition-[opacity,scale,translate] duration-150 motion-reduce:transition-none data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 " +
  "max-sm:top-auto max-sm:bottom-[var(--keyboard-inset,0px)] max-sm:left-0 max-sm:w-full max-sm:max-h-[calc(var(--visual-viewport-height,100dvh)-12px)] max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:data-[starting-style]:translate-y-6 max-sm:data-[starting-style]:scale-100 max-sm:data-[ending-style]:translate-y-6 max-sm:data-[ending-style]:scale-100";

// Pied commun : papier gris, filet au-dessus ; au téléphone, au-dessus de la barre d'accueil, sauf clavier ouvert.
export const PIED_FENETRE =
  "flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-6 py-3.5 max-sm:px-4 max-sm:pt-2.5 max-sm:pb-[max(0.625rem,env(safe-area-inset-bottom))] max-sm:in-data-[keyboard]:pb-2.5";

// Croix de fermeture : bouton fantôme, en haut à droite de la fenêtre ou du tiroir.
export const CROIX_FERMETURE = cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "absolute top-3.5 right-3.5");

// Annoncé aux lecteurs d'écran quand l'`action` d'une partie Close dure plus d'une seconde.
export const ANNONCE_ACTION = "Action en cours…";

function Dialog({ container, modal, pendingAnnouncement = ANNONCE_ACTION, children, ...props }: React.ComponentProps<typeof Base.Dialog>) {
  return (
    <Base.Dialog container={useConteneurFenetre(container)} modal={modal} pendingAnnouncement={pendingAnnouncement} {...props}>
      {children}
      {modal === false ? null : <Base.DialogBackdrop className={VOILE_FENETRE} />}
    </Base.Dialog>
  );
}

function DialogTrigger({ render, ...props }: React.ComponentProps<typeof Base.DialogTrigger>) {
  return <Base.DialogTrigger render={renduClonable(render)} {...props} />;
}

function DialogClose({ render, ...props }: React.ComponentProps<typeof Base.DialogClose>) {
  return <Base.DialogClose render={renduClonable(render)} {...props} />;
}

// Croix « Fermer » : à poser dans DialogContent quand la fenêtre en veut une (la plupart).
function DialogCloseIcon({ className, "aria-label": nom = "Fermer", ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DialogClose>>) {
  return (
    <Base.DialogClose aria-label={nom} className={cn(CROIX_FERMETURE, className)} {...props}>
      <XIcon strokeWidth={1.75} aria-hidden="true" />
    </Base.DialogClose>
  );
}

function DialogContent({ className, ref, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DialogContent>>) {
  const interne = React.useRef<HTMLDivElement | null>(null);
  const [monte, setMonte] = React.useState(false);
  const relier = React.useCallback(
    (el: HTMLDivElement | null) => {
      interne.current = el;
      setMonte(el !== null);
      if (typeof ref === "function") return ref(el);
      if (ref) ref.current = el;
    },
    [ref],
  );
  useEcarterToasts(interne, { cote: "bas", seulementEtroit: true, actif: monte });
  return <Base.DialogContent ref={relier} className={cn(PLACEMENT_FENETRE, "w-[min(560px,calc(100%-24px))]", className)} {...props} />;
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("grid gap-1.5 px-6 pt-5 pb-1 pr-14 max-sm:gap-0.5 max-sm:pt-4 max-sm:pl-4", className)} {...props} />;
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("grid min-h-0 content-start gap-5 overflow-y-auto px-6 pt-4 pb-5 max-sm:gap-3.5 max-sm:px-4 max-sm:pt-3 max-sm:pb-4", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn(PIED_FENETRE, className)} {...props} />;
}

function DialogTitle({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DialogTitle>>) {
  return <Base.DialogTitle className={cn("titre-section text-pretty text-ink", className)} {...props} />;
}

function DialogDescription({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DialogDescription>>) {
  return <Base.DialogDescription className={cn("text-[0.9375rem] text-pretty text-ink-2", className)} {...props} />;
}

const DialogShortcut = Base.DialogShortcut;
const createDialogController = Base.createDialogController;

export type { SansClasseFonction };
export {
  createDialogController,
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseIcon,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
};
