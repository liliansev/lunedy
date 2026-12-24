"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/accordion";
import { DECLENCHEUR_REPLI } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { renduClonable } from "@/components/ui/rendu";

// Sections repliables en série (modules du programme d'une formation, du constructeur, décrochage par module) : mêmes
// dessin et mouvement que <Collapsible> (chevron data-chevron qui fait un demi-tour, panneau qui glisse en 200 ms),
// un filet entre les sections. Valeur en tableau (onValueChange(valeurs, details)) ; un seul module ouvert à la fois
// par défaut, `multiple` pour en laisser plusieurs ouverts. Tab passe d'un titre à l'autre (pas de flèches, motif APG).
// Composition : <Accordion> <AccordionItem value="…"> <AccordionHeader> <AccordionTrigger>… <ChevronDown data-chevron />
// </AccordionTrigger> </AccordionHeader> <AccordionPanel>…</AccordionPanel> </AccordionItem> … </Accordion>.
// AccordionHeader rend un h3 ; `niveau` choisit un autre niveau de titre (2 sous un h1, 4 sous un h3), pour ne pas
// sauter de niveau dans la page (constat du détecteur du 2026-11-13 : h1 puis h3 dans le programme de la leçon).
// `render` garde le dernier mot.

function Accordion<T extends string = string>({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Base.Accordion<T>>, "className"> & { className?: string }) {
  return <Base.Accordion<T> className={cn("grid", className)} {...props} render={renduClonable(props.render)} />;
}

function AccordionItem<T extends string = string>({
  className,
  render,
  ...props
}: Omit<React.ComponentProps<typeof Base.AccordionItem<T>>, "className"> & {
  className?: string;
  render?: React.ComponentProps<typeof Base.AccordionHeader>["render"];
}) {
  return <Base.AccordionItem<T> className={cn("border-b border-line last:border-b-0", className)} {...props} render={renduClonable(render)} />;
}

const TITRES = { 2: "h2", 3: "h3", 4: "h4" } as const;

function AccordionHeader({
  className,
  niveau,
  render,
  ...props
}: Omit<React.ComponentProps<typeof Base.AccordionHeader>, "className"> & { className?: string; niveau?: keyof typeof TITRES }) {
  const Titre = niveau ? TITRES[niveau] : null;
  return (
    <Base.AccordionHeader className={cn("text-base font-normal", className)} {...props} render={renduClonable(render ?? (Titre ? <Titre /> : undefined))} />
  );
}

function AccordionTrigger({ className, ...props }: Omit<React.ComponentProps<typeof Base.AccordionTrigger>, "className"> & { className?: string }) {
  return (
    <Base.AccordionTrigger
      className={cn(DECLENCHEUR_REPLI, "flex w-full items-center gap-3 text-left hover:bg-hover active:bg-hover pointer-coarse:min-h-11", className)}
      {...props}
    />
  );
}

function AccordionPanel({ className, ...props }: Omit<React.ComponentProps<typeof Base.AccordionPanel>, "className"> & { className?: string }) {
  return (
    <Base.AccordionPanel
      className={cn(
        "h-(--accordion-panel-height) overflow-hidden transition-[height] duration-200 ease-fil data-ending-style:h-0 data-starting-style:h-0",
        className,
      )}
      {...props}
    />
  );
}

export { Accordion, AccordionItem, AccordionHeader, AccordionTrigger, AccordionPanel };
