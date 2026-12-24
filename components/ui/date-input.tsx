"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/date-input";
import { cn } from "cn";

// Date tapée partie par partie (jour, mois, année, puis l'heure avec `granularity="minute"`), dans l'ordre du français.
// Valeur ISO : « 2026-12-03 », ou « 2026-12-03T18:30 » avec l'heure (heure locale, sans fuseau : l'écran la lit en
// heure de Paris), null tant qu'une partie manque. La boîte a le dessin d'un champ et prend son halo au focus.
export const CHAMP_SEGMENTE =
  "flex h-(--h-controle) w-full min-w-0 cursor-text items-center rounded-controle border border-control-line bg-surface px-3 text-(length:--texte-controle) text-ink tabular-nums shadow-(--ombre-controle) transition-[border-color,box-shadow] duration-150 ease-fil pointer-coarse:text-base hover:border-ink-3 has-[input:focus]:border-primary has-[input:focus]:shadow-[0_0_0_3px_var(--focus-ring)] aria-invalid:border-error data-[invalid]:border-error has-[[aria-invalid=true]]:border-error data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

// Chaque partie est un petit champ : surlignée en voile jaune quand elle a le focus, en encre 3 tant qu'elle est vide.
export const SEGMENT =
  "min-w-0 rounded-[4px] bg-transparent px-px text-center tabular-nums caret-transparent outline-none field-sizing-content focus:bg-choisi focus:text-ink focus-visible:outline-none data-[empty]:text-ink-3 focus:data-[empty]:text-ink-2 data-[type=literal]:px-0.5 data-[type=literal]:text-ink-3";

function DateInput({
  className,
  children,
  locale = "fr-FR",
  ...props
}: Omit<React.ComponentProps<typeof Base.DateInput>, "className"> & { className?: string }) {
  return (
    <Base.DateInput locale={locale} className={cn(CHAMP_SEGMENTE, className)} {...props}>
      {children ?? (({ segments }) => segments.map((segment) => <DateInputSegment key={segment.key} segment={segment} />))}
    </Base.DateInput>
  );
}

function DateInputSegment({ className, ...props }: Omit<React.ComponentProps<typeof Base.DateInputSegment>, "className"> & { className?: string }) {
  return <Base.DateInputSegment className={cn(SEGMENT, className)} {...props} />;
}

export { DateInput, DateInputSegment };
