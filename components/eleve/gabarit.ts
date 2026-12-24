// Marges de la scène de l'accueil et de la page d'une formation, écrites une seule fois pour la page et son squelette
// (G-22). Les valeurs fluides sont des jetons de app/globals.css (@theme, --spacing-scene-*).

// Affiche « Reprendre » de l'accueil : 22 à 32 px sur les côtés, 26 à 40 px en haut, 22 à 30 px en bas.
export const MARGES_AFFICHE = "px-scene-x pt-scene-haut pb-scene-bas";

// En-tête de la page d'une formation : le fil de nœuds monte plus près du bord (22 à 28 px).
export const MARGES_ENTETE = "px-scene-x pt-scene-entete pb-scene-bas";

// Panneau posé dans la scène, à droite de l'affiche ou de l'en-tête (« À suivre », reprise) : 12 à 18 px du bord,
// collé au haut quand il passe sous le texte.
export const MARGES_PANNEAU_SCENE = "m-scene-encart mt-0 @min-[860px]:mt-scene-encart";

// Squelettes : hauteur d'un titre de page (jeton --text-page) et d'un titre poster.
export const HAUTEUR_TITRE_PAGE = "h-(--text-page)";
export const HAUTEUR_TITRE_POSTER = "h-[clamp(2.5rem,6vw,4rem)]";
