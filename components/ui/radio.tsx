"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/radio";
import { cn } from "cn";

// Groupe de boutons radio : une seule tabulation, flèches entre les choix. Valeur : une chaîne, ou null quand rien
// n'est coché (`onValueChange(value, details)`). Nommé par un FieldLabel (dans un Field) ou une légende (FieldSet).
function RadioGroup<T extends string = string>({ className, ...props }: Omit<React.ComponentProps<typeof Base.RadioGroup<T>>, "className"> & { className?: string }) {
  return <Base.RadioGroup<T> className={cn("grid w-full gap-1", className)} {...props} />;
}

// Bouton radio : mêmes contour (3:1), survol grisé, focus et zone de toucher que la case. Le point est le contour épaissi à 5 px,
// sans indicateur ; RadioIndicator reste là pour un dessin à soi. La zone de toucher part de l'intérieur du contour : coché
// (contour de 5 px), elle tombait à 37 px ; `data-[checked]:after:-inset-[18px]` la ramène à 44.
function Radio({ className, ...props }: Omit<React.ComponentProps<typeof Base.Radio>, "className"> & { className?: string }) {
  return (
    <Base.Radio
      className={cn(
        "peer relative flex aspect-square size-[18px] shrink-0 cursor-pointer rounded-full border-[1.5px] border-control-line bg-surface transition-[background-color,border-color,border-width] duration-150 ease-fil after:absolute after:-inset-x-3 after:-inset-y-2 pointer-coarse:after:-inset-[14.5px] pointer-coarse:data-[checked]:after:-inset-[18px] focus-clavier:border-primary aria-invalid:border-error not-data-[disabled]:not-data-[checked]:hover:border-ink-3 not-data-[disabled]:not-data-[checked]:hover:bg-survol-contour not-data-[disabled]:not-data-[checked]:in-[label:hover]:border-ink-3 not-data-[disabled]:not-data-[checked]:in-[label:hover]:bg-survol-contour data-[checked]:border-[5px] data-[checked]:border-cta data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function RadioIndicator({ className, ...props }: Omit<React.ComponentProps<typeof Base.RadioIndicator>, "className"> & { className?: string }) {
  return <Base.RadioIndicator className={className} {...props} />;
}

export { Radio, RadioGroup, RadioIndicator };
