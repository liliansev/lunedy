import { ContenuBarre } from "@/components/barre-laterale";
import { BARRE_ELEVE } from "@/components/eleve/navigation-eleve";
import { TiroirNavigation } from "@/components/tiroir-navigation";

// Mode cinéma : la leçon n'a pas la barre latérale de l'espace élève. Le bouton du menu, dans la barre de la leçon,
// ouvre la même barre en tiroir (liens, formations, compte, thème), tirée de la même source que l'espace élève.
export function MenuLecon() {
  return (
    <TiroirNavigation variante="eleve">
      <ContenuBarre {...BARRE_ELEVE} />
    </TiroirNavigation>
  );
}
