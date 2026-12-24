import { Suspense } from "react";
import { RaccourcisEspace } from "@/components/raccourcis/raccourcis-espace";
import { FONCTIONS_PAR_DEFAUT } from "@/lib/fonctions-base";
import { lireFonctions } from "@/lib/fonctions";
import { NAVIGATION_ELEVE, raccourcisActifs } from "@/lib/raccourcis-navigation";

// Raccourcis de l'espace élève et de la leçon : « G puis L » (Lives) n'existe que quand la fonction Lives est allumée
// (lib/fonctions-base.ts). En attendant la lecture des réglages, les valeurs par défaut.
export function RaccourcisEleve() {
  return (
    <Suspense fallback={<RaccourcisEspace navigation={raccourcisActifs(NAVIGATION_ELEVE, FONCTIONS_PAR_DEFAUT)} />}>
      <RaccourcisSelonFonctions />
    </Suspense>
  );
}

async function RaccourcisSelonFonctions() {
  return <RaccourcisEspace navigation={raccourcisActifs(NAVIGATION_ELEVE, await lireFonctions())} />;
}
