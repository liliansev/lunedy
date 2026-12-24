import { Play } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

// Scène : le fond tramé d'une grille où passent les moments d'apprentissage. Elle suit le thème : lavande très pâle en
// clair, aubergine en sombre ; son accent (progression, nœuds faits, coches) est le violet. - reliure : couverture de
// cahier, violet plein au bouton jaune dans les deux thèmes, pour ce qui porte un titre (formation, offre, module fini).
// Sert au lecteur, à l'affiche « Reprendre », au jalon, aux couvertures de formation et aux vignettes de l'admin. -
// trame : pas de la grille, 14 (défaut : 28 px, couvertures, affiche, vignettes) ou 18 (30 px, lecteur) ; les valeurs
// gardent les anciens noms ; - coins : "carte" 22 px (défaut), "affiche" 26 px (« Reprendre »), "panneau" 18 px
// (lecteur dans une page), "tuile" 12 px (vignette d'admin), "aucun" (lecteur pleine largeur) ; - filet : bord de 1 px
// en filet de scène. Sans lui, toute scène à coins (carte, affiche, panneau, tuile) porte d'office un liseré rentré de
// 1 px au même filet : sans lui, la scène se fondait dans le papier et ne se détachait plus. La scène sans coins (bande
// pleine largeur) n'en porte pas : son bord bas est l'affaire de la page ; - lueur : halo jaune très léger (9 %) venu
// du coin haut droit, où tombe la lumière (affiche « Reprendre ») : une ambiance, pas un sens, d'où le jaune constant
// même en clair. La scène est un conteneur (@container/scene) : titres et boutons s'y règlent sur sa largeur, pas sur
// la fenêtre. L'anneau de focus y suit --canvas-anneau (encre en clair, jaune en sombre). Ses enfants : SceneSurtitre,
// SceneTitre, SceneBoutonLecture, <Progress ton="canevas">, <Button variant="jaune" | "scene">.
export function sceneClasses({
  trame = 14,
  coins = "carte",
  filet = false,
  lueur = false,
  reliure = false,
}: {
  trame?: 14 | 18;
  coins?: "carte" | "affiche" | "panneau" | "tuile" | "aucun";
  filet?: boolean;
  lueur?: boolean;
  reliure?: boolean;
} = {}) {
  return cn(
    "trame-canevas group/scene @container/scene relative isolate overflow-hidden text-on-canvas [--anneau:var(--canvas-anneau)]",
    reliure && "dark reliure",
    trame === 18 && "trame-large",
    coins === "carte" && "rounded-carte",
    coins === "affiche" && "rounded-affiche",
    coins === "panneau" && "rounded-panneau",
    coins === "tuile" && "rounded-tuile",
    filet && "border border-canvas-line",
    !filet && coins !== "aucun" && "shadow-[inset_0_0_0_1px_var(--canvas-line)]",
    lueur &&
      "before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[radial-gradient(90%_80%_at_90%_0%,var(--lueur-scene),transparent_60%)]",
  );
}

export function Scene({ trame, coins, filet, lueur, reliure, className, ...props }: ComponentProps<"div"> & Parameters<typeof sceneClasses>[0]) {
  return <div data-slot="scene" className={cn(sceneClasses({ trame, coins, filet, lueur, reliure }), className)} {...props} />;
}

// Ligne de méta sur la scène : Inter 12 px 500 (voix surtitre), texte de scène secondaire (« Make · Module 3 · Leçon 3 »).
export function SceneSurtitre({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("surtitre text-xs text-on-canvas-2", className)} {...props} />;
}

// Titre sur la scène : "poster" (lecteur et affiche, 24 à 68 px) ou "couverture" (mot-titre d'une formation, 28 à
// 46 px), Inter 700, approche -0,035em, selon la largeur de la scène.
export function SceneTitre({ taille = "poster", className, ...props }: ComponentProps<"p"> & { taille?: "poster" | "couverture" }) {
  return (
    <p
      lang="fr"
      className={cn(taille === "poster" ? "titre-poster" : "titre-couverture", "text-on-canvas hyphens-auto [overflow-wrap:anywhere]", className)}
      {...props}
    />
  );
}

// Bouton de lecture : disque blanc nacré, triangle à l'encre, dans les deux thèmes (2026-12-16, à la place du pêche à
// icône noire) ; ombre portée douce, plus haute au survol de la scène, et agrandi de 6 % (200 ms). "grand" : 56 à 80 px (lecteur) ; "moyen" : 44 à 60 px (affiche « Reprendre »). Dans un lien (vignette
// cliquable), passez decoratif : un <span> masqué aux lecteurs d'écran, le lien porte le nom.
export function SceneBoutonLecture({
  taille = "grand",
  decoratif = false,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { taille?: "grand" | "moyen"; decoratif?: boolean; children?: ReactNode }) {
  const classes = cn(
    "relative cible-tactile grid flex-none place-items-center rounded-full bg-lecture text-on-lecture shadow-bouton-lecture transition-[scale,box-shadow,opacity] duration-200 ease-fil group-hover/scene:scale-106 group-hover/scene:shadow-bouton-lecture-survol active:scale-100 active:duration-0",
    taille === "grand"
      ? "size-[clamp(56px,7vw,80px)] [&_svg]:size-[clamp(22px,2.6vw,30px)]"
      : "size-[clamp(44px,6vw,60px)] [&_svg]:size-[clamp(18px,2vw,22px)]",
    className,
  );
  const icone = children ?? <Play className="translate-x-[2px] fill-current" strokeWidth={1.75} aria-hidden="true" />;
  if (decoratif) {
    return (
      <span className={classes} aria-hidden="true">
        {icone}
      </span>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {icone}
    </button>
  );
}
