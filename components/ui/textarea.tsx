import type * as React from "react";
import * as Base from "@ui-sdk/react/textarea";
import { cn } from "cn";

// Zone de texte : mêmes contour, halo de focus et état d'erreur que le champ, 16 px pour éviter le zoom d'iOS (gardés
// au doigt même si l'appelant passe une taille plus petite), texte indicatif en ardoise 3. Elle suit son texte
// (`autoResize` d'UI SDK, actif par défaut) entre `rows` et un `max-h-*` éventuel ; `autoResize={false}` pour une
// hauteur fixe.
function Textarea({
  className,
  autoResize = true,
  rows,
  style,
  ...props
}: Omit<React.ComponentProps<typeof Base.Textarea>, "className"> & { className?: string }) {
  return (
    <Base.Textarea
      autoResize={autoResize}
      rows={rows}
      // `rows` ne compte plus quand le champ suit son texte (`field-sizing: content`) : la hauteur de départ vient d'ici
      style={rows && rows > 1 ? { minHeight: `calc(${rows}lh + 1rem + 2px)`, ...style } : style}
      className={cn(
        "flex min-h-10 w-full min-w-0 rounded-controle border border-control-line bg-surface px-3 py-2 text-base text-ink shadow-pose transition-[border-color,box-shadow] duration-150 ease-fil outline-none placeholder:text-indicatif pointer-coarse:text-base hover:border-ink-3 focus:border-primary focus:shadow-[0_0_0_3px_var(--focus-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error aria-invalid:focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--error)_22%,transparent)]",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
