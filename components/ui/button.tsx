import type * as React from "react";
import * as Base from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

import { Spinner } from "@/components/ui/spinner";

// Bouton : pastille, 600. Principal anthracite en clair, blanc cassé en sombre (2026-12-10, --cta) ; `jaune` (nom
// historique : l'action principale d'un écran, une au plus, même dessin) et `scene` sur la scène (affiche « Reprendre
// », lecteur, jalon). Focus : règle unique de globals.css (anneau encre, ou blanc cassé sur fond noir ; pointeurs fins
// seulement), donc pas d'outline-none ici. Au doigt, une zone de 44 px (cible-tactile) sans changer le dessin, sauf en
// xs (barres d'outils serrées, champs composés). Pressé : fond tout de suite (duration-0), retour en 180 ms. Flèche de
// fin (ArrowRight) qui glisse de 3 px au survol, ArrowLeft vers la gauche. Enfoncé (aria-pressed) : plein à l'encre
// (--cta), comme <Toggle>. Attente : voir Button. Éteint (variante `eteint` de globals.css) : encre 3, sans ombre ni
// opacité ; un seul dessin pour les boutons pleins et à contour (fond de survol, filet).
const buttonVariantsCva = cva(
  "group/button relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent bg-clip-padding text-[0.9375rem] leading-none font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow,translate,opacity] duration-180 ease-fil select-none active:duration-0 active:not-aria-[haspopup]:translate-y-0 disabled:pointer-events-none aria-disabled:pointer-events-none eteint:text-ink-3 eteint:shadow-none aria-pressed:border-transparent aria-pressed:bg-cta aria-pressed:text-on-cta aria-pressed:hover:bg-cta-survol aria-pressed:hover:text-on-cta aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_.lucide-arrow-left]:transition-transform [&_.lucide-arrow-left]:duration-200 [&_.lucide-arrow-left]:ease-fil [&_.lucide-arrow-right]:transition-transform [&_.lucide-arrow-right]:duration-200 [&_.lucide-arrow-right]:ease-fil hover:[&_.lucide-arrow-left]:-translate-x-[3px] hover:[&_.lucide-arrow-right]:translate-x-[3px]",
  {
    variants: {
      variant: {
        // Éteint, dans les deux thèmes : fond de survol (creux relevé, visible sur le papier comme sur une carte), filet,
        // texte en encre 3, sans opacité (en sombre, un blanc à 45 % se lisait comme un autre bouton ; en clair, le
        // libellé tombait sous 4,5:1).
        // Anthracite et reflet de 1 px en haut en clair, blanc cassé en sombre (2026-12-10). Jamais l'accent : il marque les états.
        default:
          "border-cta-filet bg-cta text-on-cta shadow-(--cta-reflet) hover:-translate-y-px hover:bg-cta-survol active:bg-cta-survol eteint:border-line eteint:bg-hover",
        // Survol, appui et menu ouvert : `survol-contour`, un cran plus foncé que `hover`
        outline:
          "border-line-strong bg-surface text-ink shadow-pose hover:-translate-y-px hover:border-control hover:bg-survol-contour active:border-control active:bg-survol-contour aria-expanded:bg-survol-contour eteint:border-line eteint:bg-hover",
        // Voile pierre, sans filet : action discrète posée sur une carte
        secondary: "bg-accent-soft text-ink hover:-translate-y-px hover:bg-hover active:bg-hover aria-expanded:bg-hover eteint:bg-hover",
        // Discret : poids 500 en encre 2, pour ne plus se lire comme un titre ni rivaliser avec le contour ; survol,
        // appui et menu ouvert au même gris que le contour (`survol-contour`). Sert aux boutons icône, aux menus et à
        // l'action qui se passe (« Plus tard », « Annuler »). Éteint : pas de fond à griser, le libellé reste en encre
        // 3 et l'icône passe en encre 4 (3:1 suffit à un pictogramme)
        ghost:
          "font-medium text-ink-2 hover:bg-survol-contour hover:text-ink active:bg-survol-contour active:text-ink aria-expanded:bg-survol-contour aria-expanded:text-ink eteint:[&_svg]:text-ink-4",
        destructive: "bg-error text-on-error hover:-translate-y-px hover:opacity-90 active:opacity-90 eteint:border-line eteint:bg-hover",
        // Plus de variante `link` : ses usages de l'admin sont passés en discret. Action principale d'un écran, une au
        // plus (Reprendre, Voir les formules, Rejoindre le live) : même dessin que le principal. Le nom reste pour ses
        // appelants.
        jaune:
          "border-cta-filet bg-cta text-on-cta shadow-(--cta-reflet) hover:-translate-y-px hover:bg-cta-survol active:bg-cta-survol eteint:border-line eteint:bg-hover",
        // Sur la scène : boutons icône seulement, comme les commandes du lecteur, contour clair à 18 %. Un libellé sur
        // la scène est un bouton principal ou à contour.
        scene:
          "border-on-canvas/18 [.reliure_&]:border-on-canvas/50 text-on-canvas hover:bg-on-canvas/8 dark:hover:bg-on-canvas/13 active:bg-on-canvas/8 dark:active:bg-on-canvas/13 aria-expanded:bg-on-canvas/8 dark:aria-expanded:bg-on-canvas/13 eteint:border-canvas-line eteint:text-on-canvas-2",
      },
      size: {
        default:
          "cible-tactile h-10 gap-2 px-4 text-[0.90625rem] max-sm:h-9 max-sm:px-3.5 max-sm:text-sm has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "cible-tactile h-8 gap-1.5 px-3.5 text-[0.8125rem] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        lg: "cible-tactile h-12 gap-2.5 px-[22px] text-[0.96875rem] max-sm:h-10 max-sm:px-[18px] max-sm:text-[0.90625rem] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        icon: "cible-tactile size-10 max-sm:size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "cible-tactile size-8",
        "icon-lg": "cible-tactile size-12 max-sm:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

// Classes fusionnées (tailwind-merge) : sur un lien, la bordure de la variante doit remplacer le `border-transparent` de base.
function buttonVariants(props?: Parameters<typeof buttonVariantsCva>[0]) {
  return cn(buttonVariantsCva(props));
}

// Attente : un `onClick` qui rend une promesse met le bouton en attente (UI SDK : aria-busy, aria-disabled,
// data-pending) jusqu'à son issue ; `chargement` fait de même pour une attente que le bouton ne suit pas (soumission
// d'un formulaire). Dans les deux cas il garde son aspect, son libellé et le focus, l'anneau de 14 px remplace l'icône,
// et l'annonce d'attente est en français. Gardez `disabled` pour une action impossible (encre 3, sans ombre).
// `className` : une chaîne seulement (fusionnée avec la variante).
type ButtonProps = Omit<React.ComponentProps<typeof Base.Button>, "className" | "children"> &
  VariantProps<typeof buttonVariantsCva> & { className?: string; children?: React.ReactNode; chargement?: boolean };

function Button({
  className,
  variant = "default",
  size = "default",
  chargement = false,
  disabled,
  focusableWhenDisabled,
  pendingAnnouncement = "Chargement",
  children,
  ...props
}: ButtonProps) {
  return (
    <Base.Button
      aria-busy={chargement || undefined}
      disabled={disabled || chargement}
      focusableWhenDisabled={chargement || focusableWhenDisabled}
      pendingAnnouncement={pendingAnnouncement}
      className={cn(buttonVariants({ variant, size }), "aria-busy:[&>svg]:hidden", className)}
      {...props}
    >
      {(etat) => (
        <>
          {chargement || etat.pending ? <Spinner data-icon="inline-start" /> : null}
          {children}
        </>
      )}
    </Base.Button>
  );
}

export { Button, buttonVariants };
