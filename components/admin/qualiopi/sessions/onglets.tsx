"use client";

import { type GroupeVolets, OngletsVolets, type Volet } from "@/components/onglets-volets";

export type Onglet = Volet | GroupeVolets;

// Onglets de la page d'une session (administration et espace formateur) : les volets partagés de toute l'app
// (components/onglets-volets.tsx), adresse `?onglet=`.
export function OngletsSession({ onglets, initial }: { onglets: Onglet[]; initial: string }) {
  return <OngletsVolets volets={onglets} initial={initial} etiquette="Volets de la session" />;
}
