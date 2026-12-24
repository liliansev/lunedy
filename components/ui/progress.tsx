"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/progress";
import { cn } from "@/lib/utils";

// Barre de progression : rail creux aux coins pleins, remplissage qui glisse en 300 ms. Pour une tâche qui avance
// (leçons faites, envoi d'un fichier) ; une mesure qui ne « finit » pas (part des élèves qui ont terminé une leçon) est
// un <Meter>, même dessin. Tons (`ton` sur la racine) : accent (défaut : noir en clair, jaune en sombre), jaune (jaune
// plein sur tout fond : à garder au sombre, le jaune n'atteint pas 3:1 sur le clair), attention (étape qui décroche),
// canevas (scène et programme de la leçon : rail en texte de scène à 16 %, remplissage en accent de la scène, encre en
// clair et jaune en sombre depuis le 2026-11-13, comme le ton accent). Tailles (`taille`) : defaut 6 px, fine 4 px,
// epaisse 14 px aux coins de 5 px. En sombre, le rail passe en encre claire à 14 % (le filet sombre se confondait avec
// la carte). Le pourcentage s'écrit à côté, en chiffres tabulaires (<ProgressValue>) : la barre seule ne suffit pas.
// Composition de UI SDK : <Progress value={47} aria-label="…"> <ProgressTrack><ProgressIndicator /></ProgressTrack>
// </Progress>, avec <ProgressLabel> et <ProgressValue> avant la piste au besoin. Texte lu : `getValueLabel`.

type Ton = "accent" | "jaune" | "attention" | "canevas";
type Taille = "defaut" | "fine" | "epaisse";
export type ApparenceJauge = { ton?: Ton; taille?: Taille };

// Racine, piste et remplissage, communs à Progress et Meter : la racine porte data-ton et data-taille, que la piste et
// le remplissage lisent (groupe « jauge »).
export const JAUGE_RACINE = "group/jauge grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5";
export const JAUGE_PISTE = cn(
  "relative col-span-full flex h-1.5 w-full items-center overflow-hidden rounded-full bg-sunken dark:bg-ink/20",
  "group-data-[ton=canevas]/jauge:bg-on-canvas/16 dark:group-data-[ton=canevas]/jauge:bg-on-canvas/16",
  "group-data-[taille=fine]/jauge:h-1 group-data-[taille=epaisse]/jauge:h-3.5 group-data-[taille=epaisse]/jauge:rounded-[5px] group-data-[taille=epaisse]/jauge:bg-surface-2",
);
export const JAUGE_REMPLISSAGE = cn(
  "h-full rounded-full bg-marque-trait transition-[width] duration-300 ease-fil group-data-[taille=epaisse]/jauge:rounded-[5px]",
  "group-data-[ton=jaune]/jauge:bg-jaune group-data-[ton=attention]/jauge:bg-warn group-data-[ton=canevas]/jauge:bg-canvas-accent",
);
export const JAUGE_LIBELLE = "texte-meta text-ink-2";
// Valeur en Inter à chiffres tabulaires (plus de mono depuis le 2026-12-05) ; « 47 % » avec espace fine insécable (locale fr-FR).
export const JAUGE_VALEUR = "justify-self-end text-xs text-ink-2 tabular-nums";

// `locale` en français par défaut : sans lui, UI SDK écrit la valeur en anglais côté serveur (« 47% »).
function Progress({
  className,
  ton = "accent",
  taille = "defaut",
  locale = "fr-FR",
  ...props
}: Omit<React.ComponentProps<typeof Base.Progress>, "className"> & ApparenceJauge & { className?: string }) {
  return <Base.Progress data-ton={ton} data-taille={taille} locale={locale} className={cn(JAUGE_RACINE, className)} {...props} />;
}

function ProgressTrack({ className, ...props }: Omit<React.ComponentProps<typeof Base.ProgressTrack>, "className"> & { className?: string }) {
  return <Base.ProgressTrack className={cn(JAUGE_PISTE, className)} {...props} />;
}

// Indéterminée (value={null}) : pas de largeur, le remplissage pulse sur toute la piste.
function ProgressIndicator({ className, ...props }: Omit<React.ComponentProps<typeof Base.ProgressIndicator>, "className"> & { className?: string }) {
  return <Base.ProgressIndicator className={cn(JAUGE_REMPLISSAGE, "data-indeterminate:w-full data-indeterminate:animate-pulse", className)} {...props} />;
}

function ProgressLabel({ className, ...props }: Omit<React.ComponentProps<typeof Base.ProgressLabel>, "className"> & { className?: string }) {
  return <Base.ProgressLabel className={cn(JAUGE_LIBELLE, className)} {...props} />;
}

function ProgressValue({ className, ...props }: Omit<React.ComponentProps<typeof Base.ProgressValue>, "className"> & { className?: string }) {
  return <Base.ProgressValue className={cn(JAUGE_VALEUR, className)} {...props} />;
}

export { Progress, ProgressTrack, ProgressIndicator, ProgressLabel, ProgressValue };
