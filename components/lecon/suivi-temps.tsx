"use client";

import { useEffect } from "react";

// Temps passé sur la leçon (Qualiopi, preuve de réalisation à distance) : toutes les 30 s, un envoi à
// /api/qualiopi/temps tant que la page est visible, la fenêtre active, et que l'élève a interagi (souris, doigt,
// clavier, défilement) ou qu'une vidéo de la page a joué dans les 5 dernières minutes. La route ne compte que pour un
// élève inscrit à une session de la formation ; pour les autres, elle répond sans rien écrire. Rien à l'écran.
const PERIODE_MS = 30_000;
const PRESENCE_MS = 5 * 60_000;

export function SuiviTemps({ leconId }: { leconId: string }) {
  useEffect(() => {
    // Arriver sur la leçon est déjà un geste de l'élève
    let derniere = Date.now();
    const marquer = () => {
      derniere = Date.now();
    };
    const gestes = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
    for (const g of gestes) window.addEventListener(g, marquer, { passive: true });
    // Défilement de la page ou d'un panneau, lecture d'une vidéo (timeupdate tourne tant qu'elle joue) : en capture,
    // ces événements ne remontent pas jusqu'à la fenêtre
    document.addEventListener("scroll", marquer, { capture: true, passive: true });
    document.addEventListener("timeupdate", marquer, { capture: true, passive: true });
    document.addEventListener("play", marquer, { capture: true, passive: true });

    const minuterie = window.setInterval(() => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) return;
      const videoEnLecture = Array.from(document.querySelectorAll("video")).some((v) => !v.paused && !v.ended);
      if (!videoEnLecture && Date.now() - derniere > PRESENCE_MS) return;
      fetch("/api/qualiopi/temps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leconId }),
        keepalive: true,
      }).catch((erreur: unknown) => console.warn("[temps] envoi non abouti", erreur));
    }, PERIODE_MS);

    return () => {
      window.clearInterval(minuterie);
      for (const g of gestes) window.removeEventListener(g, marquer);
      document.removeEventListener("scroll", marquer, { capture: true });
      document.removeEventListener("timeupdate", marquer, { capture: true });
      document.removeEventListener("play", marquer, { capture: true });
    };
  }, [leconId]);
  return null;
}
