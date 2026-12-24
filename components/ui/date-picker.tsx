"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/date-picker";
import { formatDate } from "@ui-sdk/react/date";
import { cn } from "cn";
import { CalendarDaysIcon, XIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { CalendarMois } from "@/components/ui/calendar";
import { InputGroup } from "@/components/ui/input-group";
import { APPARITION_FLOTTANTE, CONTENU_FLOTTANT } from "@/components/ui/menu";

// Date tapée en français (« 03/12/2026 », validée à Entrée ou en quittant le champ) ou choisie dans le calendrier.
// Valeur ISO sans fuseau, ou [début, fin] en `mode="range"`. Sans enfants : le champ (DatePickerInput et le bouton du
// calendrier dans un InputGroup) et la fenêtre du calendrier. Les parties du calendrier (components/ui/calendar.tsx)
// se posent aussi dans DatePickerContent.
type Chaine<P> = Omit<P, "className"> & { className?: string };
type Etat = { value: Base.DatePickerValue; mode: Base.DatePickerMode; locale: string };

const EtatDate = React.createContext<Etat | null>(null);

function DatePicker({
  className,
  children,
  locale = "fr-FR",
  weekStartsOn = 1,
  weekdayFormat = "short",
  ...props
}: Chaine<React.ComponentProps<typeof Base.DatePicker>>) {
  return (
    <Base.DatePicker locale={locale} weekStartsOn={weekStartsOn} weekdayFormat={weekdayFormat} className={cn("w-full min-w-0", className)} {...props}>
      {(etat) => (
        <EtatDate.Provider value={{ value: etat.value, mode: etat.mode, locale }}>
          {typeof children === "function" ? (
            children(etat)
          ) : children !== undefined ? (
            children
          ) : (
            <>
              <InputGroup className="pr-1">
                <DatePickerInput />
                <DatePickerTrigger />
              </InputGroup>
              <DatePickerContent />
            </>
          )}
        </EtatDate.Provider>
      )}
    </Base.DatePicker>
  );
}

// Champ sans boîte : il se pose dans un InputGroup, qui porte le contour et le halo.
function DatePickerInput({ className, ...props }: Chaine<React.ComponentProps<typeof Base.DatePickerInput>>) {
  return (
    <Base.DatePickerInput
      className={cn(
        "h-full w-full min-w-0 flex-1 bg-transparent px-3 text-(length:--texte-controle) text-ink tabular-nums outline-none placeholder:text-indicatif focus-visible:outline-none pointer-coarse:text-base disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}

function libelleChoix(etat: Etat | null) {
  const libelle = etat?.mode === "range" ? "Choisir des dates" : "Choisir une date";
  if (!etat || etat.value === null) return libelle;
  if (Array.isArray(etat.value)) return `${libelle}, du ${formatDate(etat.value[0], etat.locale)} au ${formatDate(etat.value[1], etat.locale)}`;
  return `${libelle}, ${formatDate(etat.value, etat.locale)}`;
}

// Bouton du calendrier, nommé en français avec la date choisie.
// Bêta UI SDK : nom par défaut en anglais (« Choose date »), remplacé ici.
function DatePickerTrigger({ className, children, "aria-label": nom, ...props }: Chaine<React.ComponentProps<typeof Base.DatePickerTrigger>>) {
  const etat = React.useContext(EtatDate);
  return (
    <Base.DatePickerTrigger
      aria-label={nom ?? libelleChoix(etat)}
      className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "data-[open]:bg-hover data-[open]:text-ink", className)}
      {...props}
    >
      {children ?? <CalendarDaysIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.DatePickerTrigger>
  );
}

// Fenêtre ancrée sous le champ : liste flottante du projet, calendrier d'un mois par défaut.
function DatePickerContent({
  className,
  children,
  align = "start",
  sideOffset = 6,
  "aria-label": nom,
  ...props
}: Chaine<React.ComponentProps<typeof Base.DatePickerContent>>) {
  const etat = React.useContext(EtatDate);
  return (
    <Base.DatePickerContent
      align={align}
      sideOffset={sideOffset}
      aria-label={nom ?? (etat?.mode === "range" ? "Choisir des dates" : "Choisir une date")}
      className={cn(CONTENU_FLOTTANT, APPARITION_FLOTTANTE, "p-3", className)}
      {...props}
    >
      {children ?? <CalendarMois />}
    </Base.DatePickerContent>
  );
}

// Format attendu (« JJ/MM/AAAA ») : il décrit le champ.
function DatePickerHint({ className, ...props }: Chaine<React.ComponentProps<typeof Base.DatePickerHint>>) {
  return <Base.DatePickerHint className={cn("texte-meta text-ink-3 tabular-nums", className)} {...props} />;
}

function DatePickerClear({ className, children, "aria-label": nom = "Effacer la date", ...props }: Chaine<React.ComponentProps<typeof Base.DatePickerClear>>) {
  return (
    <Base.DatePickerClear aria-label={nom} className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "data-[empty]:hidden", className)} {...props}>
      {children ?? <XIcon strokeWidth={1.75} aria-hidden="true" />}
    </Base.DatePickerClear>
  );
}

// Raccourci (« 7 derniers jours ») : bouton à contour, enfoncé (aria-pressed) quand sa valeur est celle choisie.
function DatePickerPreset({ className, ...props }: Chaine<React.ComponentProps<typeof Base.DatePickerPreset>>) {
  return <Base.DatePickerPreset className={cn(buttonVariants({ variant: "outline", size: "sm" }), className)} {...props} />;
}

export { DatePicker, DatePickerClear, DatePickerContent, DatePickerHint, DatePickerInput, DatePickerPreset, DatePickerTrigger };
