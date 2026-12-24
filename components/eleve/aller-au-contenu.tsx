"use client";

import type { MouseEvent } from "react";

// Premier élément du clavier : saute la navigation et va au contenu de la page. Next garde les pages quittées dans le
// DOM, masquées (Activity) : plusieurs #contenu peuvent coexister, le lien vise celui qui est affiché (R-ELE-C).
function allerAuContenu(evenement: MouseEvent<HTMLAnchorElement>) {
  const cible = [...document.querySelectorAll<HTMLElement>("[id=contenu]")].find((el) => el.checkVisibility?.() ?? el.offsetParent !== null);
  if (!cible) return;
  evenement.preventDefault();
  cible.scrollIntoView({ block: "start" });
  cible.focus({ preventScroll: true });
}

// Focalisé, il s'affiche en haut et au centre de la fenêtre, en pastille flottante : sur la zone de contenu quand la barre
// latérale est là, sur la partie vide de la barre haute au téléphone et de la barre de la leçon ; jamais sur le logo
// ni sur le bouton du menu, en haut à gauche.
export function AllerAuContenu() {
  return (
    <a
      href="#contenu"
      onClick={allerAuContenu}
      className="sr-only rounded-full text-sm font-semibold whitespace-nowrap text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-1/2 focus:z-50 focus:-translate-x-1/2 focus:bg-surface focus:px-4 focus:py-2.5 focus:shadow-flottant focus:ring-1 focus:ring-line min-[880px]:focus:left-[calc(50%+116px)]"
    >
      Aller au contenu
    </a>
  );
}
