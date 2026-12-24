"use client";

import { useSyncExternalStore } from "react";

// Aperçu en cours, côté navigateur : publié par components/apercu/suivi-apercu.tsx (rendu pour un admin seulement), lu par
// les formulaires que l'aperçu désactive (commentaires, captures, livrable d'atelier). Faux pour tout élève, et tant que
// la bande n'est pas arrivée : le serveur refuse de toute façon (REFUS_APERCU, components/apercu/messages.ts).
let actif = false;
const abonnes = new Set<() => void>();

export function signalerApercu(valeur: boolean) {
  if (valeur === actif) return;
  actif = valeur;
  for (const prevenir of abonnes) prevenir();
}

function sAbonner(prevenir: () => void) {
  abonnes.add(prevenir);
  return () => abonnes.delete(prevenir);
}

export function useApercuActif() {
  return useSyncExternalStore(
    sAbonner,
    () => actif,
    () => false,
  );
}
