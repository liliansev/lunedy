import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

// Carte. Une source pour tous les conteneurs : - repos : carte blanche, coins de 22 px, filet ET ombre douce ;
// panneaux, cartes, listes de lives ; - interactive : carte cliquable (lien), trois changements au survol : monte de 2
// px, ombre de survol, filet appuyé ; la flèche marquée data-fleche glisse de 3 px et passe en encre (jaune en sombre)
// ; pressée, elle redescend ; - cadre : tableau ou liste de lignes, coins de 18 px, filet seul (en-têtes sur papier
// gris), sans ombre. Pour un lien : <Link className={cardVariants({ variant: "interactive" })}>…<ArrowRight data-fleche
// /></Link>.
const cardVariants = cva("group/card flex min-w-0 flex-col overflow-hidden border bg-card text-card-foreground", {
  variants: {
    variant: {
      repos: "rounded-2xl border-line shadow-repos",
      interactive:
        "rounded-2xl border-line shadow-repos transition-[translate,box-shadow,border-color] duration-200 ease-fil hover:-translate-y-0.5 hover:border-line-strong hover:shadow-survol active:translate-y-0 active:shadow-repos active:duration-0 [&_[data-fleche]]:text-ink-3 [&_[data-fleche]]:transition-[translate,color] [&_[data-fleche]]:duration-200 [&_[data-fleche]]:ease-fil hover:[&_[data-fleche]]:translate-x-[3px] hover:[&_[data-fleche]]:text-accent-text focus-visible:[&_[data-fleche]]:text-accent-text",
      cadre: "rounded-panneau border-line",
    },
  },
  defaultVariants: {
    variant: "repos",
  },
});

function Card({
  className,
  size = "default",
  variant = "repos",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" } & VariantProps<typeof cardVariants>) {
  return (
    <div
      data-slot="card"
      data-size={size}
      data-variant={variant}
      className={cn(
        cardVariants({ variant }),
        "gap-(--card-spacing) py-(--card-spacing) text-sm [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className,
      )}
      {...props}
    />
  );
}

// Titre de carte : Inter 600, 16 px. Un titre de panneau : className="titre-section".
function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn("titre-carte text-ink group-data-[size=sm]/card:text-sm", className)} {...props} />;
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-description" className={cn("texte-meta text-ink-3", className)} {...props} />;
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-(--card-spacing)", className)} {...props} />;
}

// Pied de carte : filet au-dessus, 13 px, action à gauche et flèche à droite (carte de formation).
function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center justify-between gap-2 border-t border-line px-(--card-spacing) py-3 texte-meta", className)}
      {...props}
    />
  );
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent, cardVariants };
