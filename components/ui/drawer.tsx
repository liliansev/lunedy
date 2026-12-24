"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/drawer";
import { cn } from "cn";
import { XIcon } from "lucide-react";

import { ANNONCE_ACTION, CROIX_FERMETURE, type SansClasseFonction, useConteneurFenetre } from "@/components/ui/dialog";
import { renduClonable } from "@/components/ui/rendu";
import { useEcarterToasts } from "@/components/ui/toast";

// Tiroir : feuille sur papier, ombre flottante, même voile que les fenêtres (sans flou : son opacité suit le glissé).
// Le côté se choisit sur la racine (`side`, en bas par défaut dans UI SDK). Le tiroir se place et se déplace seul
// (glissé au doigt, à la souris, crans `snapPoints`) : ne jamais lui donner de position ni de `translate`. Bord libre
// arrondi de 22 px (rayon des cartes) pour le haut et le bas ; feuille du bas au-dessus de la barre d'accueil. Rendu
// dans <body> comme les fenêtres. Les toasts s'écartent d'un tiroir de droite ou du bas.

type Cote = "top" | "right" | "bottom" | "left";
const CoteTiroir = React.createContext<Cote>("bottom");

function coteReel(side: React.ComponentProps<typeof Base.Drawer>["side"]): Cote {
  if (side === "start") return "left";
  if (side === "end") return "right";
  return side ?? "bottom";
}

function Drawer({ container, pendingAnnouncement = ANNONCE_ACTION, children, ...props }: React.ComponentProps<typeof Base.Drawer>) {
  return (
    <CoteTiroir value={coteReel(props.side)}>
      <Base.Drawer container={useConteneurFenetre(container)} pendingAnnouncement={pendingAnnouncement} {...props}>
        {children}
        {props.modal === false ? null : <Base.DrawerBackdrop className="fixed inset-0 z-50 bg-voile-fenetre" />}
      </Base.Drawer>
    </CoteTiroir>
  );
}

function DrawerTrigger({ render, ...props }: React.ComponentProps<typeof Base.DrawerTrigger>) {
  return <Base.DrawerTrigger render={renduClonable(render)} {...props} />;
}

function DrawerClose({ render, ...props }: React.ComponentProps<typeof Base.DrawerClose>) {
  return <Base.DrawerClose render={renduClonable(render)} {...props} />;
}

// Croix « Fermer » en haut à droite de la feuille.
function DrawerCloseIcon({ className, "aria-label": nom = "Fermer", ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DrawerClose>>) {
  return (
    <Base.DrawerClose aria-label={nom} className={cn(CROIX_FERMETURE, "top-3 right-3", className)} {...props}>
      <XIcon strokeWidth={1.75} aria-hidden="true" />
    </Base.DrawerClose>
  );
}

// Poignée (barre grise) : un appui passe au cran suivant, les flèches choisissent un cran.
function DrawerHandle({ className, "aria-label": nom = "Redimensionner", ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DrawerHandle>>) {
  return (
    <Base.DrawerHandle
      aria-label={nom}
      className={cn(
        "mx-auto mt-2.5 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-line-strong outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

const CONTENU_TIROIR =
  "relative flex flex-col gap-4 border-line bg-surface bg-clip-padding text-sm text-ink shadow-flottant outline-none " +
  "data-[side=bottom]:max-h-[calc(100dvh-48px)] data-[side=bottom]:w-full data-[side=bottom]:rounded-t-carte data-[side=bottom]:border-t data-[side=bottom]:pb-[env(safe-area-inset-bottom)] " +
  // Sous le bord d'une feuille du bas : du papier, pour que l'étirement au-delà du cran ne montre pas la page.
  "data-[side=bottom]:after:absolute data-[side=bottom]:after:inset-x-0 data-[side=bottom]:after:top-full data-[side=bottom]:after:h-[50vh] data-[side=bottom]:after:bg-surface " +
  "data-[side=top]:max-h-[calc(100dvh-48px)] data-[side=top]:w-full data-[side=top]:rounded-b-carte data-[side=top]:border-b data-[side=top]:pt-[env(safe-area-inset-top)] " +
  "data-[side=left]:h-full data-[side=left]:w-[min(24rem,85vw)] data-[side=left]:border-r " +
  "data-[side=right]:h-full data-[side=right]:w-[min(24rem,85vw)] data-[side=right]:border-l";

function DrawerContent({ className, ref, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DrawerContent>>) {
  const cote = React.use(CoteTiroir);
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
  useEcarterToasts(interne, { cote: cote === "bottom" ? "bas" : "droite", actif: monte && (cote === "bottom" || cote === "right") });
  return <Base.DrawerContent ref={relier} className={cn(CONTENU_TIROIR, className)} {...props} />;
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-header" className={cn("flex flex-col gap-0.5 p-4 pr-14", className)} {...props} />;
}

function DrawerBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-body" className={cn("min-h-0 flex-1 overflow-y-auto px-4", className)} {...props} />;
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />;
}

function DrawerTitle({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DrawerTitle>>) {
  return <Base.DrawerTitle className={cn("font-heading text-base font-semibold text-ink", className)} {...props} />;
}

function DrawerDescription({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.DrawerDescription>>) {
  return <Base.DrawerDescription className={cn("text-sm text-ink-3", className)} {...props} />;
}

const DrawerShortcut = Base.DrawerShortcut;
const DrawerOutlet = Base.DrawerOutlet;
const createDrawerController = Base.createDrawerController;

export {
  createDrawerController,
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerCloseIcon,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerOutlet,
  DrawerShortcut,
  DrawerTitle,
  DrawerTrigger,
};
