import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Carte d'une partie de la fiche élève (Accès, Progression, Tags, Notes, Activité…) : même dessin que les cartes de
// l'Accueil de l'admin (filet seul, titre de carte, lignes séparées d'un filet d'un bord à l'autre). L'en-tête porte le
// titre, un cadenas quand l'élève ne voit jamais cette partie (`reserve` : le mot lu, « réservés à l’équipe »), et à
// droite l'action de la partie, en bouton discret. Le corps arrive sous un filet : chaque bloc y pose son retrait
// (RETRAIT_CARTE_FICHE) pour que ses lignes aillent d'un bord à l'autre.
export const RETRAIT_CARTE_FICHE = "px-carte";

export function CarteFiche({
  id,
  titre,
  reserve,
  action,
  children,
  className,
}: {
  id: string;
  titre: ReactNode;
  reserve?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong", className)}>
      <div className={cn("flex min-h-8 items-center justify-between gap-3 pt-4 pb-3", RETRAIT_CARTE_FICHE)}>
        <h2 id={id} className="titre-carte flex min-w-0 items-center gap-1.5">
          {titre}
          {reserve ? (
            <>
              <Lock className="size-3.5 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">, {reserve}</span>
            </>
          ) : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
