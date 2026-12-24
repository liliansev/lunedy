"use client";

import { useLayoutEffect, useRef } from "react";

type Cible = { id: string; fin?: boolean; depuisNotification?: boolean };

function poser({ id, fin, depuisNotification }: Cible) {
  // La région des toasts rend le focus à l’élément d’avant quand on quitte sa notification : on la quitte d’abord.
  if (depuisNotification) (document.activeElement as HTMLElement | null)?.blur();
  const el = document.getElementById(id);
  el?.focus();
  if (fin && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) el.setSelectionRange(el.value.length, el.value.length);
}

// Focus après une modification de liste (ajout, suppression, déplacement) : posé juste après le rendu qui
// affiche l'élément, avant la frappe suivante. Sans nouveau rendu, il est posé à l'image suivante.
export function useFocusApresRendu() {
  const enAttente = useRef<Cible | null>(null);
  useLayoutEffect(() => {
    const cible = enAttente.current;
    if (!cible) return;
    enAttente.current = null;
    poser(cible);
  });
  return (cible: Cible) => {
    enAttente.current = cible;
    requestAnimationFrame(() => {
      if (enAttente.current !== cible) return;
      enAttente.current = null;
      poser(cible);
    });
  };
}
