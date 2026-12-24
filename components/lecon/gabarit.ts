// Gabarit de la page de leçon, écrit une seule fois pour la page, son squelette et les affiches de la scène (G-22).
// Marges et repère : jetons de app/globals.css (@theme, --spacing-lecon-*, --spacing-jalon) ; les places du poster,
// propres à la scène, restent ici.

// Page de leçon dès 1 000 px : le contenu à gauche, le programme dans une colonne fixe de 320 à 400 px à droite, sur
// toute la hauteur de l'écran (2026-12-05 ; avant, un panneau flottant à ombre qui remontait dans la bande). En dessous,
// une seule colonne, et le programme s'ouvre en tiroir depuis la barre.
export const PAGE_LECON = "@min-[1000px]/lecon:grid-cols-[minmax(0,1fr)_clamp(320px,28cqi,400px)]";

// Colonne du programme : fond de la page, filet à gauche, sans ombre ; elle reste à l'écran pendant que la leçon défile.
// Le filet court sur toute la hauteur de la page (COLONNE_PROGRAMME) ; le programme, lui, tient dans l'écran et y
// défile (PROGRAMME_COLLE).
export const COLONNE_PROGRAMME = "hidden border-l border-line bg-background text-ink @min-[1000px]/lecon:block";
export const PROGRAMME_COLLE = "sticky top-0 flex h-dvh min-h-0 flex-col";

// Colonne du contenu, à côté d'une vidéo : toute la place libre, jusqu'à 1 280 px (le lecteur ne grandit pas au-delà).
export const GRILLE_LECON = "mx-auto grid w-full max-w-[1280px] grid-cols-1 px-lecon-x";

// Colonne du contenu d'une leçon sans vidéo : à la mesure de la leçon (max-w-lecon), centrée dans la place libre.
// `GRILLE_AVEC_COTE` : la carte du livrable d'un atelier se pose à droite du contenu dès 1 280 px de page.
export const GRILLE_COMPACTE = "mx-auto grid w-full max-w-[calc(var(--container-lecon)+2*var(--spacing-lecon-x))] grid-cols-1 px-lecon-x";
export const GRILLE_AVEC_COTE =
  "@min-[1280px]/lecon:max-w-[calc(var(--container-lecon)+2*var(--spacing-lecon-x)+344px)] @min-[1280px]/lecon:grid-cols-[minmax(0,var(--container-lecon))_320px] @min-[1280px]/lecon:gap-x-6";

// Bande de la scène : blanc cassé en clair, noir neutre en sombre (depuis le 2026-11-12 ; avant, sombre dans les deux
// thèmes), lumière en haut à droite. Un filet de la scène marque la limite entre la salle et la page.
export const FOND_BANDE =
  "bg-[radial-gradient(120%_140%_at_80%_0%,var(--canvas-haut)_0%,var(--canvas)_55%,var(--canvas-bas)_100%)] border-b border-canvas-line";

// Barre fine en tête de la leçon : menu et retour à la formation à gauche, place de la leçon au centre, recherche (et
// bouton du programme sous 1 000 px) à droite. Trois colonnes, pour que le centre le reste quel que soit le titre.
// Sous 640 px, la place de la leçon s'efface (classe CENTRE_BARRE) et la barre n'a plus que deux colonnes.
export const BARRE_BANDE =
  "grid h-[58px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pr-lecon-x pl-[clamp(6px,1vw,16px)] @min-[640px]/lecon:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]";
export const CENTRE_BARRE = "@max-[639px]/lecon:hidden";

// Respirations de la bande (scène) et de la partie claire (en-tête, contenu). Sans scène (texte, quiz, check-list,
// atelier), le titre de la page ouvre la partie claire : MARGES_TITRE. En bas, 64 px, ou la place de la bulle d'aide
// quand elle est là (--bulle-aide, globals.css) : la fin de la leçon se lit au-dessus d'elle.
export const MARGES_BANDE = "gap-y-4 pt-lecon-haut pb-lecon-bas";
export const MARGES_CLAIRE = "pt-lecon-entete pb-[max(64px,var(--bulle-aide,0px))]";
export const MARGES_TITRE = "pt-[clamp(28px,4vw,48px)] pb-[max(64px,var(--bulle-aide,0px))]";

// Repère rond d'une affiche (jalon, cadenas d'un module fermé) : 56 à 80 px selon la largeur de la scène.
export const REPERE_AFFICHE = "size-jalon [&_svg]:size-jalon-icone";

// Scène compacte d'une leçon sans lecteur qui garde sa scène (jalon, leçon fermée) et son squelette : 160 px au moins,
// le titre et son repère ; 196 px dès 1 000 px. Un titre très long la fait grandir plutôt que d'être coupé.
export const SCENE_COMPACTE = "min-h-[160px] @min-[1000px]/lecon:min-h-[196px]";

// Place du titre poster et du bouton sur la scène (lecteur, vidéo en préparation, repère d'une scène compacte).
export const POSTER_GAUCHE = "left-[clamp(18px,3.5%,34px)]";
export const POSTER_DROITE = "right-[clamp(18px,4%,40px)]";
export const POSTER_BAS = "bottom-[clamp(18px,7%,44px)]";

// Titre d'une leçon vidéo : sur l'image dès 700 px de page (TITRE_SUR_IMAGE, classe du titre poster), sous le lecteur en
// dessous (TITRE_SOUS_LECTEUR, gardé pour les lecteurs d'écran au-dessus) : jamais les deux à la fois (2026-11-13).
export const TITRE_SUR_IMAGE = "@max-[699px]/lecon:hidden";
export const TITRE_SOUS_LECTEUR = "@min-[700px]/lecon:sr-only";
