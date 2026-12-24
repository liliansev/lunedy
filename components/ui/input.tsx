import type * as React from "react";
import * as Base from "@ui-sdk/react/input";
import { cn } from "cn";

// Champ : carte blanche, contour de contrôle (3,4:1), 40 px, coins de 12 px, 16 px, ombre posée (variables
// --h-controle, --texte-controle, --ombre-controle : dans l'admin, au pointeur fin, 32 px et 14 px, même dessin depuis
// le 2026-12-10, voir globals.css) ; survol contour encre 3 ; focus contour encre (jaune en sombre) et halo jaune de 3
// px (son propre focus, d'où outline-none). Texte indicatif en `indicatif` (4,6:1 en clair, plus clair que l'encre 3 :
// un champ vide ne se lit plus comme rempli). Au doigt, le texte reste à 16 px même si l'appelant passe une taille plus
// petite (zoom d'iOS) : pointer-coarse:text-base. Erreur : aria-invalid, posé par le Field invalide.
export const CHAMP =
  "h-(--h-controle) w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 text-(length:--texte-controle) text-ink shadow-(--ombre-controle) transition-[border-color,box-shadow] duration-150 ease-fil outline-none placeholder:text-indicatif pointer-coarse:text-base hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error aria-invalid:focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--error)_22%,transparent)]";

// Props d'UI SDK : `value` et `defaultValue` en chaîne, `onValueChange(value, details)` ; `onChange` natif marche aussi.
function Input({ className, ...props }: Omit<React.ComponentProps<typeof Base.Input>, "className"> & { className?: string }) {
  return <Base.Input className={cn(CHAMP, className)} {...props} />;
}

export { Input };
