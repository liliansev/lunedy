"use client";

import { useEffect } from "react";
import { annoncerLancement } from "@/components/lecteur/enchainement";

// Un clic sur le lien d'une leçon (programme, fil des leçons, reprise, leçon précédente ou suivante) annonce son
// lancement : si c'est une leçon vidéo, le lecteur de la page qui arrive démarre la lecture tout seul, sans second clic
// sur le bouton de lecture. Le clic vaut geste de l'élève, le navigateur accepte donc la lecture avec le son. Clic du
// milieu, Cmd ou Ctrl (nouvel onglet) et adresse tapée ou rechargée ne lancent rien.
const LECON = /^\/formations\/[^/]+\/[^/]+\/?$/;

export function LancementAuClic() {
  useEffect(() => {
    const surClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const lien = (e.target as Element | null)?.closest?.("a[href]");
      if (!(lien instanceof HTMLAnchorElement) || lien.target === "_blank" || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, window.location.href);
      if (url.origin !== window.location.origin || !LECON.test(url.pathname)) return;
      annoncerLancement(url.pathname.replace(/\/$/, ""));
    };
    document.addEventListener("click", surClic, { capture: true });
    return () => document.removeEventListener("click", surClic, { capture: true });
  }, []);
  return null;
}
