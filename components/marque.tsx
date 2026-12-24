"use client";

import { createContext, type ReactNode, use } from "react";
import { type Marque, marqueDuBuild } from "@/lib/marque-base";

// Marque (lib/marque.ts) pour les composants clients, posée par le layout racine. Hors de ce layout (global-error), la
// marque figée à la construction.
const ContexteMarque = createContext<Marque>(marqueDuBuild());

export function FournisseurMarque({ marque, children }: { marque: Marque; children: ReactNode }) {
  return <ContexteMarque value={marque}>{children}</ContexteMarque>;
}

export function useMarque() {
  return use(ContexteMarque);
}

// Nom de la marque, en texte
export function NomMarque({ court = false }: { court?: boolean }) {
  const marque = useMarque();
  return court ? marque.nomCourt : marque.nom;
}
