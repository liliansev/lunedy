"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/label";
import { cn } from "cn";

// Libellé : 13 px 600 au-dessus du champ. Hors d'un Field : `htmlFor` vers le contrôle, ou le contrôle dans le libellé
// (une case, un interrupteur). Dans un Field, FieldLabel.
export const LIBELLE =
  "texte-meta flex items-center gap-2 leading-none font-semibold text-ink data-[disabled]:pointer-events-none data-[disabled]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50";

function Label({ className, ...props }: Omit<React.ComponentProps<typeof Base.Label>, "className"> & { className?: string }) {
  return <Base.Label className={cn(LIBELLE, className)} {...props} />;
}

export { Label };
