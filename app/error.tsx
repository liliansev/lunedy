"use client";

import { ErreurPage } from "@/components/erreur-page";

// Filet pour une erreur dans un layout d'espace (barre latérale comprise), que les error.tsx des pages ne couvrent pas :
// la page d'erreur remplace alors tout le cadre, d'où le logo et le pied.
export default function Erreur({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErreurPage error={error} retry={retry} pleinePage />;
}
