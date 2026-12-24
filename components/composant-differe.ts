"use client";

import { type ComponentType, useCallback, useState } from "react";

// Contenu d'une fenêtre chargé à la demande plutôt qu'avec la page (palette de recherche, « Voir en tant que ») : le
// bouton et la fenêtre sont là d'emblée, le reste arrive avant le premier clic (souris qui approche, focus, page au
// repos) ou, au pire, au clic. `React.lazy` ne convient pas : même déjà chargé, il suspend un instant à l'ouverture, et le
// champ de saisie manque alors le focus (au téléphone, le clavier ne s'ouvre pas).
// `importer` se déclare hors du composant : `const importer = () => import("…").then((m) => m.Palette);`.
export function useComposantDiffere<P>(importer: () => Promise<ComponentType<P>>) {
  const [Composant, setComposant] = useState<ComponentType<P> | null>(null);
  const charger = useCallback(async () => {
    const charge = await importer();
    setComposant(() => charge);
  }, [importer]);
  return [Composant, charger] as const;
}
