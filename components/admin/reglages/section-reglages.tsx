import type { ReactNode } from "react";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const CADRE_REGLAGES = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Une section au gabarit des réglages (le même que « Mon compte ») : titre et phrase facultative à gauche dès 860 px de
// contenu, la carte à droite (au-dessous avant). La phrase tient sur une ligne de la colonne de 15rem (35 caractères
// environ), ou elle n'est pas là.
// `id` : l'ancre de la section, décalée sous la barre haute du téléphone. Partagé par les onglets des Réglages
// (Général, Organisme) depuis le 2026-12-11.
export function SectionReglages({ id, titre, description, children }: { id: string; titre: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className="grid scroll-mt-20 gap-3 min-[880px]:scroll-mt-6 @min-[860px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @min-[860px]:gap-8"
    >
      <div className="grid content-start gap-1 @min-[860px]:pt-3">
        <h2 id={`${id}-titre`} className="titre-section flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {titre}
        </h2>
        {description ? <p className="texte-meta max-w-texte text-pretty text-ink-3">{description}</p> : null}
      </div>
      <div className={cn(CADRE_REGLAGES, "min-w-0 overflow-clip")}>{children}</div>
    </section>
  );
}

// Squelette d'un onglet des Réglages : le titre, puis une section par entrée de `lignes` (son nombre de lignes à vide).
export function SqueletteReglages({ titre, lignes }: { titre: string; lignes: number[] }) {
  return (
    <>
      <div className="grid gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          {`Chargement de ${titre}…`}
        </p>
        <Skeleton className="h-8 w-40" />
      </div>
      {lignes.map((n, i) => (
        <div key={i} className="grid gap-3 @min-[860px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @min-[860px]:gap-8" aria-hidden="true">
          <div className="grid content-start gap-1.5 @min-[860px]:pt-3">
            <Skeleton className="h-5 w-44" />
          </div>
          <div className={CADRE_REGLAGES}>
            {Array.from({ length: n }, (_, j) => (
              <div key={j} className="grid gap-2 border-b border-line px-4 py-3.5 last:border-b-0">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
