import type { CSSProperties } from "react";

// Protège-cahiers (DESIGN.md) : une teinte par rubrique, toujours sous l'encre (--encre-matiere). Elle range (menu,
// formations, tuiles d'indicateurs), elle ne dit jamais un état.
export type Matiere = "jaune" | "bleu" | "vert" | "rose" | "violet" | "orange" | "menthe";

export const styleMatiere = (matiere: Matiere) => ({ "--matiere": `var(--matiere-${matiere})` }) as CSSProperties;
