"use client";

import { useCallback, useSyncExternalStore } from "react";

// Seconde courante d'une vidéo, lue à la demande : seul le composant qui l'affiche se redessine, une fois par seconde
// au plus, au lieu de tout un fil de notes ou de commentaires à chaque `timeupdate` (quatre fois par seconde).
// `trouver` doit être stable (useCallback) : il rend la vidéo de la page, ou null.
export function useMomentVideo(trouver: () => HTMLVideoElement | null) {
  const abonner = useCallback(
    (f: () => void) => {
      const v = trouver();
      if (!v) return () => undefined;
      const evenements = ["timeupdate", "seeked", "loadedmetadata", "emptied"] as const;
      for (const e of evenements) v.addEventListener(e, f);
      return () => {
        for (const e of evenements) v.removeEventListener(e, f);
      };
    },
    [trouver],
  );
  return useSyncExternalStore(
    abonner,
    () => Math.floor(trouver()?.currentTime ?? 0),
    () => 0,
  );
}
