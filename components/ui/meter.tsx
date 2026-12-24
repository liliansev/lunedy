"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/meter";
import { type ApparenceJauge, JAUGE_LIBELLE, JAUGE_PISTE, JAUGE_RACINE, JAUGE_REMPLISSAGE, JAUGE_VALEUR } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

// Jauge (rôle meter) : une mesure dans un intervalle, qui ne « finit » pas (part des élèves qui ont terminé une leçon,
// score d'un quiz, quota d'e-mails du jour). Même dessin, mêmes tons et tailles que <Progress> (components/ui/progress.tsx).
// Composition de UI SDK : <Meter value={62} aria-label="…"> <MeterTrack><MeterIndicator /></MeterTrack> </Meter>.

function Meter({
  className,
  ton = "accent",
  taille = "defaut",
  locale = "fr-FR",
  ...props
}: Omit<React.ComponentProps<typeof Base.Meter>, "className"> & ApparenceJauge & { className?: string }) {
  return <Base.Meter data-ton={ton} data-taille={taille} locale={locale} className={cn(JAUGE_RACINE, className)} {...props} />;
}

function MeterTrack({ className, ...props }: Omit<React.ComponentProps<typeof Base.MeterTrack>, "className"> & { className?: string }) {
  return <Base.MeterTrack className={cn(JAUGE_PISTE, className)} {...props} />;
}

function MeterIndicator({ className, ...props }: Omit<React.ComponentProps<typeof Base.MeterIndicator>, "className"> & { className?: string }) {
  return <Base.MeterIndicator className={cn(JAUGE_REMPLISSAGE, className)} {...props} />;
}

function MeterLabel({ className, ...props }: Omit<React.ComponentProps<typeof Base.MeterLabel>, "className"> & { className?: string }) {
  return <Base.MeterLabel className={cn(JAUGE_LIBELLE, className)} {...props} />;
}

function MeterValue({ className, ...props }: Omit<React.ComponentProps<typeof Base.MeterValue>, "className"> & { className?: string }) {
  return <Base.MeterValue className={cn(JAUGE_VALEUR, className)} {...props} />;
}

export { Meter, MeterTrack, MeterIndicator, MeterLabel, MeterValue };
