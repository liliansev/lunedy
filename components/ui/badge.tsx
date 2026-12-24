import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

// Chips et badges : pastilles de 22 px, 12 px 500. - neutre : papier gris, filet, encre 2 (chip neutre, statut sans
// couleur) ; - equipe : voile pierre, encre, sans filet (jaune en sombre) ; - jaune : jaune plein, texte noir (en
// cours, nouveau, compteur) : jamais de texte jaune sur clair ; - direct : voile corail, corail encre, Inter 12 px 600
// en casse normale, point corail à onde (ajouté seul) ; - valide : vert lisible (success-text) sur teinte verte à 12 %
// ; - attention : ambre lisible (warn-text) sur teinte ambre (à traiter) ; - timecode : voile pierre, mono 13 px, 26 px (cliquable : passez render={<button …/>}) ; Un brouillon prend la chip
// neutre « Brouillon », la même partout (plus de variante brouillon, constat NOUVEAU-D-3). Les anciennes variantes
// shadcn (default, secondary, destructive, outline, ghost, link) restent pour compatibilité.
const badgeVariants = cva(
  "group/badge inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-2.5 text-xs leading-none font-medium whitespace-nowrap transition-colors duration-150 ease-fil has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        neutre: "border-line bg-surface-2 text-ink-2",
        equipe: "bg-marque-voile text-marque-texte",
        jaune: "bg-jaune font-semibold text-on-jaune",
        direct: "gap-[7px] bg-live-soft font-semibold text-live-text",
        valide: "bg-success/12 text-success-text",
        attention: "bg-warn/12 text-warn-text",
        timecode: "h-[26px] bg-marque-voile text-[0.8125rem] text-marque-texte tabular-nums [a]:hover:bg-marque-voile/70 [button]:hover:bg-marque-voile/70",
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary: "border-line bg-surface-2 text-ink-2",
        destructive: "bg-error-soft text-error",
        outline: "border-line text-ink [a]:hover:bg-hover",
        ghost: "text-ink-2 hover:bg-hover",
        link: "text-accent-text underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "neutre",
    },
  },
);

// Sans hook : utilisable dans un composant serveur. `render` remplace la balise (lien, bouton) en gardant les classes.
function Badge({
  className,
  variant = "neutre",
  render,
  children,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { render?: React.ReactElement<{ className?: string; children?: React.ReactNode }> }) {
  const classes = cn(badgeVariants({ variant }), className);
  const contenu =
    variant === "direct" ? (
      <>
        <span className="point-onde" aria-hidden="true" />
        {children}
      </>
    ) : (
      children
    );
  if (render) {
    return React.cloneElement(render, {
      ...props,
      "data-slot": "badge",
      className: cn(classes, render.props.className),
      children: contenu,
    } as React.Attributes);
  }
  return (
    <span data-slot="badge" data-variant={variant} className={classes} {...props}>
      {contenu}
    </span>
  );
}

export { Badge, badgeVariants };
