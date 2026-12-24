import type { CSSProperties } from "react";
import { tailleAjustee } from "@/components/eleve/titre-ajuste";
import { cn } from "@/lib/utils";

// Mot-titre d'une couverture : 20 à 30 px (2026-11-13 : plus petit que le titre de la page, qui doit dominer l'accueil), réglé sur sa longueur (un titre long, faute de mot-titre, tient sur deux
// lignes sans couper un mot ni déborder). Une marge intérieure de 0,12em, reprise par une marge négative, garde dans
// la zone rognée par line-clamp les accents et jambages que l'interligne serré (0,92) ferait dépasser.
export function MotTitre({ children, className, style }: { children: string; className?: string; style?: CSSProperties }) {
  return (
    <p
      lang="fr"
      className={cn("titre-couverture -my-[0.12em] line-clamp-2 py-[0.12em] text-balance text-on-canvas hyphens-none [overflow-wrap:normal]", className)}
      style={{ fontSize: tailleAjustee(children, { max: "1.875rem", cqi: 9.5, lignes: 2, plancher: "1.25rem" }), ...style }}
    >
      {children}
    </p>
  );
}
