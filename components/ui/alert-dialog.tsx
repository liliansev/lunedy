"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/alert-dialog";
import { cn } from "cn";

import { ANNONCE_ACTION, PIED_FENETRE, PLACEMENT_FENETRE, type SansClasseFonction, useConteneurFenetre, VOILE_FENETRE } from "@/components/ui/dialog";
import { renduClonable } from "@/components/ui/rendu";
import { useEcarterToasts } from "@/components/ui/toast";

// Fenêtre d'alerte : 460 px, même voile, même ombre et même placement que les fenêtres (ancrée en bas au téléphone,
// posée sur le clavier), rendue dans <body> comme elles. Toujours modale, jamais fermée par un clic sur le voile (UI
// SDK). Chaque réponse est une AlertDialogClose (Annuler, Supprimer…) ; l'action qui agit passe par `action`, qui garde
// la fenêtre ouverte tant que sa promesse court. Le bouton danger est le seul rouge de l'interface. Média :
// `ton="erreur"` (action destructrice : supprimer, retirer) ou `ton="neutre"` (action qui se défait : archiver, mettre
// en pause). Un nom cité dans le titre passe par nomCite (lib/typographie.ts).

function AlertDialog({ container, pendingAnnouncement = ANNONCE_ACTION, children, ...props }: React.ComponentProps<typeof Base.AlertDialog>) {
  return (
    <Base.AlertDialog container={useConteneurFenetre(container)} pendingAnnouncement={pendingAnnouncement} {...props}>
      {children}
      <Base.AlertDialogBackdrop className={VOILE_FENETRE} />
    </Base.AlertDialog>
  );
}

function AlertDialogTrigger({ render, ...props }: React.ComponentProps<typeof Base.AlertDialogTrigger>) {
  return <Base.AlertDialogTrigger render={renduClonable(render)} {...props} />;
}

function AlertDialogClose({ render, ...props }: React.ComponentProps<typeof Base.AlertDialogClose>) {
  return <Base.AlertDialogClose render={renduClonable(render)} {...props} />;
}

function AlertDialogContent({ className, ref, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.AlertDialogContent>>) {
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
  return <Base.AlertDialogContent ref={relier} className={cn(PLACEMENT_FENETRE, "w-[min(460px,calc(100%-24px))]", className)} {...props} />;
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-header" className={cn("grid justify-items-start gap-1.5 px-6 pt-5 pb-1", className)} {...props} />;
}

function AlertDialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-body"
      className={cn("grid min-h-0 content-start gap-4 overflow-y-auto px-6 pt-2 pb-5 text-[0.9375rem] text-ink-2", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-dialog-footer" className={cn(PIED_FENETRE, className)} {...props} />;
}

function AlertDialogMedia({ className, ton = "erreur", ...props }: React.ComponentProps<"div"> & { ton?: "erreur" | "neutre" }) {
  return (
    <div
      data-slot="alert-dialog-media"
      data-ton={ton}
      className={cn(
        "mb-1.5 grid size-10 place-items-center rounded-tuile *:[svg:not([class*='size-'])]:size-5",
        ton === "erreur" ? "bg-error-soft text-error" : "bg-accent-soft text-ink",
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogTitle({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.AlertDialogTitle>>) {
  return <Base.AlertDialogTitle className={cn("titre-section text-pretty text-ink", className)} {...props} />;
}

function AlertDialogDescription({ className, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.AlertDialogDescription>>) {
  return <Base.AlertDialogDescription className={cn("text-[0.9375rem] text-pretty text-ink-2 [&_b]:font-semibold [&_b]:text-ink", className)} {...props} />;
}

const AlertDialogShortcut = Base.AlertDialogShortcut;
const createAlertDialogController = Base.createAlertDialogController;
const createConfirm = Base.createConfirm;

export {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogShortcut,
  AlertDialogTitle,
  AlertDialogTrigger,
  createAlertDialogController,
  createConfirm,
};
