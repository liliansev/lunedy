"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { OuvrirRecherche } from "@/components/eleve/recherche/ouvrir-recherche";
import { cn } from "@/lib/utils";

// Bouton « Rechercher… ⌘K » de la barre latérale de l'élève. Sur /recherche, il porte la page courante comme un lien de
// la barre (voile pierre, encre, 600) : l'élève voit où il est. La page elle-même a son titre pour les lecteurs d'écran.
// L'adresse ne se lit que sous <Suspense> (cacheComponents : une route à paramètres, /espaces/[cle], ne se prérend pas
// sinon) ; en attendant, le même bouton sans état.
export function RechercheLaterale() {
  return (
    <Suspense fallback={<OuvrirRecherche apparence="barre" className="w-full" />}>
      <RechercheSelonPage />
    </Suspense>
  );
}

function RechercheSelonPage() {
  const surLaPage = usePathname().startsWith("/recherche");
  return (
    <OuvrirRecherche
      apparence="barre"
      className={cn("w-full", surLaPage && "border-transparent bg-marque-voile font-semibold text-ink shadow-none hover:bg-marque-voile hover:text-ink")}
    />
  );
}
