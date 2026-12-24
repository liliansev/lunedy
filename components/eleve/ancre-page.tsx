"use client";

import { useEffect } from "react";

// Ancre d'une page de l'espace élève qui arrive après son squelette (loading.tsx) : le navigateur a déjà cherché
// l'ancre (« /compte#preferences ») avant que le contenu soit là, et ne l'a pas trouvée. Une fois la page rendue, on y
// descend (sans animation si l'élève les réduit), à l'arrivée comme à chaque nouvelle ancre. `ancres` : les seuls
// identifiants visés (une adresse ne fait pas défiler vers n'importe quel élément). L'élément visé garde sa marge de
// défilement (scroll-mt) : sous la barre haute du téléphone, il reste visible.
export function AncrePage({ ancres }: { ancres: readonly string[] }) {
  useEffect(() => {
    function aller() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!ancres.includes(id)) return;
      const cible = document.getElementById(id);
      if (!cible) return;
      const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cible.scrollIntoView({ block: "start", behavior: reduit ? "auto" : "smooth" });
    }
    aller();
    window.addEventListener("hashchange", aller);
    return () => window.removeEventListener("hashchange", aller);
  }, [ancres]);
  return null;
}
