"use client";

import { annoncerLancement } from "@/components/lecteur/enchainement";
import { RaccourciLien } from "@/components/raccourcis/raccourcis-espace";
import { TOUCHES_LECON } from "@/lib/raccourcis-navigation";

// Raccourcis d'une page de leçon, déclarés une fois (les boutons qui les portent peuvent être rendus deux fois) :
// Maj+N et Maj+P (comme YouTube) pour la leçon suivante et la précédente, aussi depuis le lecteur, qui n'emploie pas ces
// touches ; G puis F pour revenir au programme de la formation. Comme un clic sur leur lien, Maj+N et Maj+P lancent la
// vidéo de la leçon d'arrivée (components/lecteur/lancement-au-clic.tsx). Marquer comme terminée (T) se déclare dans
// son bouton, les onglets (1 à 4) dans la liste des onglets.

export function RaccourcisLecon({ suivante, precedente, formation }: { suivante: string | null; precedente: string | null; formation: string }) {
  return (
    <>
      {suivante ? (
        <RaccourciLien touches={TOUCHES_LECON.suivante} href={suivante} libelle="Leçon suivante" groupe="Leçon" dansLecteur avant={() => annoncerLancement(suivante)} />
      ) : null}
      {precedente ? (
        <RaccourciLien
          touches={TOUCHES_LECON.precedente}
          href={precedente}
          libelle="Leçon précédente"
          groupe="Leçon"
          dansLecteur
          avant={() => annoncerLancement(precedente)}
        />
      ) : null}
      <RaccourciLien touches={TOUCHES_LECON.formation} href={formation} libelle="Revenir au programme" groupe="Leçon" />
    </>
  );
}
