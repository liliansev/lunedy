"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/file-input";
import type { FileInputChange } from "@ui-sdk/react/file-input";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { XIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

// Fichiers (choisis, déposés ou collés), vérifiés par `accept`, `maxSize`, `maxFiles` et `validate`, envoyés par le
// formulaire sous `name`. L'envoi au serveur reste à l'écran. Tailles : formatFileSize(octets, "fr-FR") → « 1,2 Mo ».
type Chaine<P> = Omit<P, "className"> & { className?: string };

const fichiers = (n: number) => `${n} fichier${n > 1 ? "s" : ""}`;

// Annonce d'UI SDK en anglais par défaut : la même, en français.
function annonce(change: FileInputChange) {
  if (change.reason === "reset") return null;
  const parties: string[] = [];
  if (change.added.length) parties.push(`${fichiers(change.added.length)} ${change.added.length > 1 ? "ajoutés" : "ajouté"}.`);
  if (change.rejected.length) parties.push(`${fichiers(change.rejected.length)} ${change.rejected.length > 1 ? "refusés" : "refusé"}.`);
  if (change.removed.length && !change.added.length) {
    parties.push(change.removed.length === 1 ? `${change.removed[0].name} retiré.` : `${fichiers(change.removed.length)} retirés.`);
  }
  return parties.length ? parties.join(" ") : null;
}

function FileInput({ className, announcement = annonce, ...props }: Chaine<React.ComponentProps<typeof Base.FileInput>>) {
  return <Base.FileInput announcement={announcement} className={cn("flex w-full min-w-0 flex-col gap-2", className)} {...props} />;
}

// Bouton qui ouvre le sélecteur de fichiers : dessin d'un Button (variantes et tailles de buttonVariants, contour par
// défaut). Dans un Field, le libellé du champ le nomme avec son propre texte. Largeur ajustée au libellé (w-fit), sauf
// pour un bouton icône, qui garde son carré (2026-11-13 : w-fit écrasait la largeur de size="icon").
function FileInputTrigger({
  className,
  variant = "outline",
  size = "default",
  ...props
}: Chaine<React.ComponentProps<typeof Base.FileInputTrigger>> & VariantProps<typeof buttonVariants>) {
  return <Base.FileInputTrigger className={cn(buttonVariants({ variant, size }), !size?.startsWith("icon") && "w-fit", className)} {...props} />;
}

// Zone de dépôt : filet pointillé, éclairée en voile jaune quand des fichiers la survolent, en erreur s'ils seront
// refusés. Toujours avec un FileInputTrigger dedans (clavier et lecteurs d'écran).
function FileInputDropzone({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FileInputDropzone>>) {
  return (
    <Base.FileInputDropzone
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-panneau border border-dashed border-line-strong bg-surface px-4 py-6 text-center text-sm text-ink-2 transition-[background-color,border-color] duration-150 ease-fil data-[dragging]:border-primary data-[dragging]:bg-choisi data-[drag-reject]:border-error data-[drag-reject]:bg-error-soft data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function FileInputList({ className, ...props }: Chaine<React.ComponentProps<typeof Base.FileInputList>>) {
  return <Base.FileInputList className={cn("grid gap-1.5", className)} {...props} />;
}

const FichierCourant = React.createContext<File | null>(null);

// Un fichier de la liste (flèches entre les fichiers, Suppr pour retirer). Ses enfants peuvent être une fonction de
// son état (`file`, `index`) ; le fichier est aussi transmis à FileInputItemRemove pour le nommer.
function FileInputItem({ className, children, ...props }: Chaine<React.ComponentProps<typeof Base.FileInputItem>>) {
  return (
    <Base.FileInputItem
      className={cn(
        "anneau-dedans flex min-h-10 min-w-0 items-center gap-2.5 rounded-controle border border-line bg-surface px-3 py-1.5 text-sm text-ink",
        className,
      )}
      {...props}
    >
      {(etat) => <FichierCourant.Provider value={etat.file}>{typeof children === "function" ? children(etat) : children}</FichierCourant.Provider>}
    </Base.FileInputItem>
  );
}

// Croix qui retire le fichier, hors de la tabulation ; nommée « Retirer <nom du fichier> ».
function FileInputItemRemove({ className, children, "aria-label": nom, ...props }: Chaine<React.ComponentProps<typeof Base.FileInputItemRemove>>) {
  const fichier = React.useContext(FichierCourant);
  return (
    <Base.FileInputItemRemove
      aria-label={nom ?? (fichier ? `Retirer ${fichier.name}` : undefined)}
      className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "ml-auto", className)}
      {...props}
    >
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.FileInputItemRemove>
  );
}

export { FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger };
