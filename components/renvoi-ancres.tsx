"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Renvoi des anciennes ancres d'une page découpée en onglets (une adresse par onglet) : « /compte#factures »,
// « /admin/reglages#reglages-aide »… Le navigateur n'envoie pas l'ancre au serveur : le renvoi se fait ici, une fois la
// page ouverte, sans entrée de plus dans l'historique. `vers` : ancre (sans #) vers adresse.
export function RenvoiAncres({ vers }: { vers: Record<string, string> }) {
  const router = useRouter();
  useEffect(() => {
    const cible = vers[decodeURIComponent(window.location.hash.slice(1))];
    if (cible) router.replace(cible);
  }, [router, vers]);
  return null;
}
