"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/switch";
import { cn } from "cn";

// Interrupteur : 38 × 22 px, rail creux cerclé du contour de contrôle (3:1), allumé à l'encre. Éteint en thème sombre :
// rail gris (line-strong) et curseur clair (ink-2), sinon le curseur, couleur de carte sur un rail presque noir, ne se
// voyait pas. Focus : anneau de la règle de base ; zone de toucher de 44 px au doigt. Sans enfants, son curseur.
function Switch({ className, children, ...props }: Omit<React.ComponentProps<typeof Base.Switch>, "className"> & { className?: string }) {
  return (
    <Base.Switch
      className={cn(
        "peer group/switch relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full border border-control-line bg-sunken p-0.5 dark:not-data-[checked]:bg-line-strong transition-[background-color,border-color] duration-180 ease-fil after:absolute after:-inset-x-2 after:-inset-y-3 aria-invalid:border-error data-[checked]:border-cta data-[checked]:bg-cta data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {children ?? <SwitchThumb />}
    </Base.Switch>
  );
}

function SwitchThumb({ className, ...props }: Omit<React.ComponentProps<typeof Base.SwitchThumb>, "className"> & { className?: string }) {
  return (
    <Base.SwitchThumb
      className={cn(
        "pointer-events-none block size-4 rounded-full bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.2)] dark:not-data-[checked]:bg-ink-2 transition-transform duration-180 ease-fil data-[checked]:translate-x-4 data-[checked]:bg-on-cta rtl:data-[checked]:-translate-x-4",
        className,
      )}
      {...props}
    />
  );
}

export { Switch, SwitchThumb };
