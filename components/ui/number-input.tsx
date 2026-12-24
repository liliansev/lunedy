"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/number-input";
import { cn } from "cn";
import { MinusIcon, PlusIcon } from "lucide-react";

// Nombre : la boîte du champ (NumberInputGroup), le texte en chiffres tabulaires au milieu, des boutons − et +
// facultatifs collés aux bords. Hauteur et texte du champ (--h-controle, --texte-controle : resserrés dans
// l'administration au pointeur fin). Valeur numérique (`number | null`), affichée et lue en français.
type Chaine<P> = Omit<P, "className"> & { className?: string };

function NumberInput({ className, locale = "fr-FR", ...props }: Chaine<React.ComponentProps<typeof Base.NumberInput>>) {
  return <Base.NumberInput locale={locale} className={cn("flex w-full min-w-0 flex-col gap-1.5", className)} {...props} />;
}

function NumberInputGroup({ className, ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputGroup>>) {
  return (
    <Base.NumberInputGroup
      className={cn(
        "flex h-(--h-controle) w-full min-w-0 items-stretch overflow-hidden rounded-controle border border-control-line bg-surface text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil hover:border-ink-3 has-[input:focus]:border-primary has-[input:focus]:shadow-[0_0_0_3px_var(--focus-ring)] has-[input[aria-invalid=true]]:border-error has-[input[aria-invalid=true]]:has-[input:focus]:shadow-[0_0_0_3px_color-mix(in_srgb,var(--error)_22%,transparent)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

// Le halo est sur la boîte : le champ intérieur n'a pas d'anneau à lui.
function NumberInputControl({ className, ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputControl>>) {
  return (
    <Base.NumberInputControl
      className={cn(
        "h-full w-full min-w-0 flex-1 bg-transparent px-3 text-(length:--texte-controle) tabular-nums outline-none placeholder:text-indicatif focus-visible:outline-none pointer-coarse:text-base disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}

const BOUTON_PAS =
  "flex w-9 shrink-0 cursor-pointer items-center justify-center text-ink-2 transition-colors duration-150 ease-fil select-none pointer-coarse:w-11 hover:bg-hover hover:text-ink active:bg-hover data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[disabled]:hover:bg-transparent [&_svg]:size-4";

// Hors de la tabulation (les flèches du champ font pareil) ; nommés en français par défaut.
function NumberInputDecrement({ className, children, "aria-label": nom = "Diminuer", ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputDecrement>>) {
  return (
    <Base.NumberInputDecrement aria-label={nom} className={cn(BOUTON_PAS, "border-r border-line", className)} {...props}>
      {children ?? <MinusIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.NumberInputDecrement>
  );
}

function NumberInputIncrement({ className, children, "aria-label": nom = "Augmenter", ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputIncrement>>) {
  return (
    <Base.NumberInputIncrement aria-label={nom} className={cn(BOUTON_PAS, "border-l border-line", className)} {...props}>
      {children ?? <PlusIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.NumberInputIncrement>
  );
}

// Glisser pour changer la valeur (un libellé, une lettre d'axe) : curseur horizontal au survol.
function NumberInputScrubArea({ className, ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputScrubArea>>) {
  return <Base.NumberInputScrubArea className={cn("cursor-ew-resize select-none data-[orientation=vertical]:cursor-ns-resize", className)} {...props} />;
}

function NumberInputScrubAreaCursor({ className, ...props }: Chaine<React.ComponentProps<typeof Base.NumberInputScrubAreaCursor>>) {
  return <Base.NumberInputScrubAreaCursor className={cn("pointer-events-none text-ink [&_svg]:-mt-2 [&_svg]:-ml-2 [&_svg]:size-4", className)} {...props} />;
}

export { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement, NumberInputScrubArea, NumberInputScrubAreaCursor };
