import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes de l'espace jury, aux mesures des pages servies (en-tête, groupes de passages ; en-tête du passage, grille
// par compétence et colonne du résultat dès 1 000 px de conteneur).

function CadreLignes({ lignes = 3 }: { lignes?: number }) {
  return (
    <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 border-t border-line px-ligne py-2.5 first:border-t-0">
          <Skeleton className="size-11 flex-none rounded-tuile" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SqueletteMesPassages() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de vos passages…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[104px] w-full rounded-panneau" />
        <Skeleton className="h-4 w-28" />
        <CadreLignes lignes={3} />
        <Skeleton className="mt-2 h-4 w-20" />
        <CadreLignes lignes={2} />
      </div>
    </>
  );
}

function SqueletteCompetence() {
  return (
    <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface-2 px-ligne py-3.5">
        <Skeleton className="h-4 w-64 max-w-[60%]" />
        <Skeleton className="h-4 w-24" />
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="grid gap-3 border-t border-line px-ligne py-4 first:border-t-0">
          <Skeleton className="h-4 w-full max-w-[34rem]" />
          <Skeleton className="h-8 w-40 rounded-controle" />
          <Skeleton className="h-10 w-full rounded-controle" />
        </div>
      ))}
    </div>
  );
}

export function SquelettePassage() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la grille…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid gap-6 @min-[1000px]:grid-cols-[minmax(0,1fr)_320px] @min-[1000px]:items-start">
          <div className="grid gap-5">
            <SqueletteCompetence />
            <SqueletteCompetence />
          </div>
          <Skeleton className="hidden h-[420px] rounded-panneau @min-[1000px]:block" />
        </div>
      </div>
    </>
  );
}
