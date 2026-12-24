"use client";

import { useFormStatus } from "react-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

// Envoi du champ de la page /recherche : l'anneau de chargement pendant que les résultats arrivent (une nouvelle
// recherche garde la page précédente affichée jusqu'à la réponse, sans passer par loading.tsx). Sous 480 px de contenu,
// bouton icône de 40 px (la loupe), nommé « Rechercher » : le champ garde la largeur. La loupe ne porte pas `data-icon` :
// le retrait d'un bouton à icône de tête l'emportait sur `px-0` et la décalait de 7 px dans son rond.
export function BoutonRechercher() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" chargement={pending} aria-label="Rechercher" className="flex-none @max-[479px]:w-10 @max-[479px]:px-0">
      <Search className="@min-[480px]:hidden" strokeWidth={1.75} aria-hidden="true" />
      <span className="@max-[479px]:hidden">Rechercher</span>
    </Button>
  );
}
