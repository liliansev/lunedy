"use client";

import { useSyncExternalStore } from "react";

// Vrai quand la requête média est remplie, suivi en direct (redimensionnement, rotation). Faux au rendu serveur : un
// écran qui en dépend se rend d'abord dans sa forme étroite.
export function useRequeteMedia(requete: string) {
  return useSyncExternalStore(
    (rappel) => {
      const m = window.matchMedia(requete);
      m.addEventListener("change", rappel);
      return () => m.removeEventListener("change", rappel);
    },
    () => window.matchMedia(requete).matches,
    () => false,
  );
}
