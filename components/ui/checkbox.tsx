"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/checkbox";
import { cn } from "cn";
import { CheckIcon, MinusIcon } from "lucide-react";

// Case : 18 px, coins de 5 px, contour de contrôle (3:1), grisée au survol de la case ou de son libellé, pleine à
// l'encre quand cochée. Focus : anneau de la règle de base (pointeurs fins) et contour encre ; zone de toucher de 44 px
// au doigt. Sans enfants, la coche (ou le trait d'une case indéterminée).
function Checkbox({ className, children, ...props }: Omit<React.ComponentProps<typeof Base.Checkbox>, "className"> & { className?: string }) {
  return (
    <Base.Checkbox
      className={cn(
        "peer relative flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-[1.5px] border-control-line bg-surface text-on-cta transition-[background-color,border-color] duration-150 ease-fil after:absolute after:-inset-x-3 after:-inset-y-2 pointer-coarse:after:-inset-[14.5px] focus-clavier:border-primary aria-invalid:border-error not-data-[disabled]:not-data-[checked]:not-data-[indeterminate]:hover:border-ink-3 not-data-[disabled]:not-data-[checked]:not-data-[indeterminate]:hover:bg-survol-contour not-data-[disabled]:not-data-[checked]:not-data-[indeterminate]:in-[label:hover]:border-ink-3 not-data-[disabled]:not-data-[checked]:not-data-[indeterminate]:in-[label:hover]:bg-survol-contour data-[checked]:border-cta data-[checked]:bg-cta data-[indeterminate]:border-cta data-[indeterminate]:bg-cta data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 data-[disabled]:data-[checked]:border-control-line data-[disabled]:data-[checked]:bg-control-line",
        className,
      )}
      {...props}
    >
      {children ?? <CheckboxIndicator />}
    </Base.Checkbox>
  );
}

function CheckboxIndicator({ className, children, ...props }: Omit<React.ComponentProps<typeof Base.CheckboxIndicator>, "className"> & { className?: string }) {
  return (
    <Base.CheckboxIndicator className={cn("grid place-content-center text-current [&>svg]:size-3.5", className)} {...props}>
      {children ?? ((etat) => (etat.indeterminate ? <MinusIcon strokeWidth={2.5} aria-hidden="true" /> : <CheckIcon strokeWidth={2.5} aria-hidden="true" />))}
    </Base.CheckboxIndicator>
  );
}

// Cases qui partagent un nom et une liste de valeurs cochées (`value: string[]`), nommées par un FieldSet et sa légende.
function CheckboxGroup<T extends string = string>({ className, ...props }: Omit<React.ComponentProps<typeof Base.CheckboxGroup<T>>, "className"> & { className?: string }) {
  return <Base.CheckboxGroup<T> className={cn("flex flex-col gap-1", className)} {...props} />;
}

export { Checkbox, CheckboxGroup, CheckboxIndicator };
