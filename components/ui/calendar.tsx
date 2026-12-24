"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/calendar";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

// Calendrier : une grille par mois, une seule tabulation, flèches entre les jours. Dates ISO sans fuseau
// (« 2026-12-03 ») ; `timeZone="Europe/Paris"` fixe le jour d'aujourd'hui. En français, semaine du lundi.
type Chaine<P> = Omit<P, "className"> & { className?: string };

function Calendar({
  className,
  children,
  locale = "fr-FR",
  weekStartsOn = 1,
  weekdayFormat = "short",
  ...props
}: Chaine<React.ComponentProps<typeof Base.Calendar>>) {
  return (
    <Base.Calendar locale={locale} weekStartsOn={weekStartsOn} weekdayFormat={weekdayFormat} className={cn("inline-grid gap-3", className)} {...props}>
      {children ?? <CalendarMois />}
    </Base.Calendar>
  );
}

// En-tête (mois précédent, nom du mois, mois suivant) et grille d'un mois : le contenu par défaut d'un Calendar et d'un
// DatePickerContent. `offset` pour le second mois d'un calendrier à `months={2}` (alors `navigation={false}` sur l'un).
function CalendarMois({ offset = 0, navigation = true, className }: { offset?: number; navigation?: boolean; className?: string }) {
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <div className="flex h-8 items-center justify-between gap-2">
        {navigation ? <CalendarPrevious /> : <span className="size-8" aria-hidden="true" />}
        <CalendarHeading />
        {navigation ? <CalendarNext /> : <span className="size-8" aria-hidden="true" />}
      </div>
      <CalendarGrid offset={offset}>
        <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
        <CalendarWeeks>{(cell) => <CalendarDay value={cell.date} />}</CalendarWeeks>
      </CalendarGrid>
    </div>
  );
}

function CalendarHeading({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarHeading>>) {
  return <Base.CalendarHeading className={cn("text-sm font-semibold text-ink first-letter:uppercase", className)} {...props} />;
}

const BOUTON_MOIS = "data-[disabled]:pointer-events-none data-[disabled]:opacity-45";

function CalendarPrevious({ className, children, "aria-label": nom = "Mois précédent", ...props }: Chaine<React.ComponentProps<typeof Base.CalendarPrevious>>) {
  return (
    <Base.CalendarPrevious aria-label={nom} className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), BOUTON_MOIS, className)} {...props}>
      {children ?? <ChevronLeftIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.CalendarPrevious>
  );
}

function CalendarNext({ className, children, "aria-label": nom = "Mois suivant", ...props }: Chaine<React.ComponentProps<typeof Base.CalendarNext>>) {
  return (
    <Base.CalendarNext aria-label={nom} className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), BOUTON_MOIS, className)} {...props}>
      {children ?? <ChevronRightIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.CalendarNext>
  );
}

const SELECTEUR =
  "h-8 cursor-pointer rounded-md border border-control-line bg-surface px-2 text-sm text-ink first-letter:uppercase hover:border-ink-3 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

// Listes natives pour sauter à un mois ou une année (une date de naissance, une date lointaine).
function CalendarMonthSelect({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarMonthSelect>>) {
  return <Base.CalendarMonthSelect aria-label="Mois" className={cn(SELECTEUR, "capitalize", className)} {...props} />;
}

function CalendarYearSelect({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarYearSelect>>) {
  return <Base.CalendarYearSelect aria-label="Année" className={cn(SELECTEUR, "tabular-nums", className)} {...props} />;
}

function CalendarGrid({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarGrid>>) {
  return <Base.CalendarGrid className={cn("border-collapse", className)} {...props} />;
}

function CalendarWeekdays(props: React.ComponentProps<typeof Base.CalendarWeekdays>) {
  return <Base.CalendarWeekdays {...props} />;
}

function CalendarWeekday({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarWeekday>>) {
  return <Base.CalendarWeekday className={cn("h-7 w-9 text-center text-xs font-medium text-ink-3 pointer-coarse:w-11", className)} {...props} />;
}

function CalendarWeeks(props: React.ComponentProps<typeof Base.CalendarWeeks>) {
  return <Base.CalendarWeeks {...props} />;
}

// Jour : 36 px (44 au doigt), cercle. Aujourd'hui cerné, choisi en noir (jaune en sombre), plage en voile jaune, jour
// d'un autre mois en encre 3, indisponible barré, hors bornes à 40 %. Anneau de focus vers l'intérieur.
function CalendarDay({ className, ...props }: Chaine<React.ComponentProps<typeof Base.CalendarDay>>) {
  return (
    <Base.CalendarDay
      className={cn(
        "anneau-dedans h-9 w-9 cursor-pointer rounded-full p-0 text-center align-middle text-sm text-ink tabular-nums transition-colors duration-150 ease-fil select-none pointer-coarse:h-11 pointer-coarse:w-11 hover:bg-hover",
        "data-[outside]:text-ink-3 data-[today]:font-semibold data-[today]:shadow-[inset_0_0_0_1.5px_var(--line-strong)]",
        "data-[preview]:rounded-none data-[preview]:bg-hover data-[range-middle]:rounded-none data-[range-middle]:bg-choisi data-[range-middle]:text-ink",
        "data-[range-start]:rounded-r-none data-[range-end]:rounded-l-none data-[range-start]:data-[range-end]:rounded-full",
        "data-[selected]:not-data-[range-middle]:bg-cta data-[selected]:not-data-[range-middle]:font-semibold data-[selected]:not-data-[range-middle]:text-on-cta data-[selected]:not-data-[range-middle]:shadow-none",
        "data-[unavailable]:line-through data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[disabled]:hover:bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

export {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarMois,
  CalendarMonthSelect,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  CalendarYearSelect,
};
