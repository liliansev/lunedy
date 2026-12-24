"use client";

import { useEffect } from "react";

// Touches qui déplacent le focus : elles disent que la personne se sert d'un clavier.
const TOUCHES = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Escape"]);

// Sur un appareil tactile, l'anneau de focus reste éteint (iOS le dessinerait au toucher et après chaque .focus()).
// Mais une tablette ou un téléphone avec un clavier doit le montrer : `data-clavier` sur <html> dès qu'une touche de
// déplacement sert, retiré au premier toucher. La règle de `app/globals.css` (anneau de focus) lit cet attribut.
export function ModaliteClavier() {
  useEffect(() => {
    const racine = document.documentElement;
    const auClavier = (e: KeyboardEvent) => {
      if (TOUCHES.has(e.key)) racine.dataset.clavier = "";
    };
    const auPointeur = () => {
      delete racine.dataset.clavier;
    };
    document.addEventListener("keydown", auClavier, true);
    document.addEventListener("pointerdown", auPointeur, true);
    return () => {
      document.removeEventListener("keydown", auClavier, true);
      document.removeEventListener("pointerdown", auPointeur, true);
    };
  }, []);
  return null;
}
