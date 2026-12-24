import { SqueletteLecon } from "@/components/lecon/format-scene";

// Squelette de la leçon (F-43, E-71) au gabarit de la page (mêmes classes, components/lecon/gabarit.ts) : barre fine
// (avec le bouton « Programme » sous 1 000 px), contenu à gauche et programme en colonne à droite. Il prend la forme de
// la leçon demandée quand son type est déjà connu (programme ou « À suivre » vus dans la session) : lecteur et commandes
// pour une vidéo, titre de page pour les autres types ; sinon celle d'une vidéo.
export default function ChargementLecon() {
  return (
    <main aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de la leçon…
      </p>
      <SqueletteLecon />
    </main>
  );
}
