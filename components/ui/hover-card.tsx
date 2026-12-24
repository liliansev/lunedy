"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/hover-card";
import { cn } from "cn";

import type { SansClasseFonction } from "@/components/ui/dialog";
import { APPARITION_FLOTTANTE } from "@/components/ui/menu";
import { CARTE_FLOTTANTE } from "@/components/ui/popover";
import { renduClonable } from "@/components/ui/rendu";

// Aperçu au survol (ou après un temps de focus au clavier) : la carte flottante des popovers, en lecture. Tout ce
// qu'elle montre doit se retrouver ailleurs (au doigt, elle ne s'ouvre pas). Le déclencheur est un lien (<a href>) ;
// pour un bouton (un repère de la frise vidéo, qui déplace la lecture), `render={<button type="button" />}`.
// Délais de UI SDK : 600 ms avant l'ouverture, 300 ms avant la fermeture. Rendu sur place, comme les popovers.

function HoverCard(props: React.ComponentProps<typeof Base.HoverCard>) {
  return <Base.HoverCard {...props} />;
}

function HoverCardTrigger({ render, ...props }: React.ComponentProps<typeof Base.HoverCardTrigger>) {
  return <Base.HoverCardTrigger render={renduClonable(render)} {...props} />;
}

function HoverCardContent({ className, sideOffset = 6, ...props }: SansClasseFonction<React.ComponentProps<typeof Base.HoverCardContent>>) {
  return <Base.HoverCardContent sideOffset={sideOffset} className={cn(CARTE_FLOTTANTE, APPARITION_FLOTTANTE, "w-64", className)} {...props} />;
}

const createHoverCardController = Base.createHoverCardController;

export { createHoverCardController, HoverCard, HoverCardContent, HoverCardTrigger };
