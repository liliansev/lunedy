"use client";

import { useEffect } from "react";

// Ancres de l'espace d'un tag : #live-<id> (« Proposer un thème » depuis la page des lives), #sujet (carte de l'accueil),
// #lives. La page arrive après son squelette (loading.tsx) : le navigateur a déjà cherché l'ancre et ne l'a pas
// trouvée. Une fois la page là, on y descend, et la ligne d'un live s'éclaire un instant (voile jaune, coupé si l'élève
// réduit les animations), à l'arrivée comme à chaque nouvelle ancre.
export function AncreEspace() {
  useEffect(() => {
    function aller() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!/^(live-[A-Za-z0-9_-]{1,40}|sujet|lives)$/.test(id)) return;
      const cible = document.getElementById(id);
      if (!cible) return;
      const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cible.scrollIntoView({ block: "start", behavior: reduit ? "auto" : "smooth" });
      // Seule la ligne d'un live s'éclaire (posée sur la carte blanche, elle retrouve son fond à la fin)
      if (reduit || !id.startsWith("live-")) return;
      cible.classList.remove("animate-eclairer");
      // Relance l'animation si la même cible est visée deux fois
      void cible.offsetWidth;
      cible.classList.add("animate-eclairer");
    }
    aller();
    window.addEventListener("hashchange", aller);
    return () => window.removeEventListener("hashchange", aller);
  }, []);
  return null;
}
