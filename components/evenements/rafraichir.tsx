"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Recharge la page quand un moment est passé depuis son rendu : ouverture du lien, début, fin d'un live,
// fermeture du lien. Vérifié toutes les 30 s et au retour sur l'onglet (sortie de veille, onglet gelé par iOS).
// `attente` : un live est en cours sans lien de visio ; l'admin peut l'ajouter à tout moment, rien ne le
// signale au navigateur : la page se recharge toutes les minutes tant que l'onglet est visible.
export function RafraichirAuxMoments({ moments, rendue, attente = false }: { moments: string[]; rendue: string; attente?: boolean }) {
  const router = useRouter();
  const cle = moments.join("|");
  useEffect(() => {
    const depuis = Date.parse(rendue);
    const instants = cle
      .split("|")
      .filter(Boolean)
      .map((iso) => Date.parse(iso))
      .filter((t) => t > depuis);
    let fait = false;
    const verifier = () => {
      if (fait || document.visibilityState === "hidden") return;
      // Une marge de 5 s : l'horloge du serveur décide de l'ouverture, pas celle du poste.
      const momentPasse = instants.some((t) => Date.now() >= t + 5_000);
      const lienAttendu = attente && Date.now() - depuis >= 60_000;
      if (momentPasse || lienAttendu) {
        fait = true;
        router.refresh();
      }
    };
    const minuterie = setInterval(verifier, 30_000);
    document.addEventListener("visibilitychange", verifier);
    window.addEventListener("focus", verifier);
    window.addEventListener("pageshow", verifier);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener("visibilitychange", verifier);
      window.removeEventListener("focus", verifier);
      window.removeEventListener("pageshow", verifier);
    };
  }, [cle, rendue, attente, router]);
  return null;
}
