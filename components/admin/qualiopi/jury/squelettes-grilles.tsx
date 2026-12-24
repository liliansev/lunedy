import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes des pages Grilles d'évaluation, aux mesures des pages rendues : servis par loading.tsx pendant la
// navigation, puis par la limite <Suspense> de la page le temps de lire la session et la base.

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Liste : en-tête (titre, phrase d'une ligne, bouton), puis une ligne par grille (titre, repères, menu « … »)
export function SqueletteGrilles() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des grilles…
      </p>
      <div className="flex items-start justify-between gap-4" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-60 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-40 @max-[560px]:size-11" />
      </div>
      <div className={CADRE} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line px-ligne py-3.5 first:border-t-0">
            <div className="grid gap-2">
              <Skeleton className="h-4 w-64 max-w-full" />
              <Skeleton className="h-3 w-80 max-w-full" />
            </div>
            <Skeleton className="size-8 rounded-md" />
          </div>
        ))}
      </div>
    </>
  );
}

// Éditeur : lien de retour, en-tête, carte de la certification, liste des compétences, barre d'enregistrement
export function SqueletteGrille() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la grille…
      </p>
      <div className="grid gap-3" aria-hidden="true">
        <Skeleton className="h-4 w-36" />
        <div className="flex items-start justify-between gap-4">
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="size-10 @max-[560px]:size-11" />
        </div>
      </div>
      <div className="grid w-full max-w-page-formulaire gap-6" aria-hidden="true">
        {[3, 4].map((champs, s) => (
          <div key={s} className="grid gap-2.5">
            <Skeleton className="h-5 w-32" />
            <div className={cn(CADRE, "grid gap-4 px-ligne py-4")}>
              {Array.from({ length: champs }, (_, i) => (
                <div key={i} className="grid gap-1.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-10 w-full rounded-md" />
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="grid gap-2.5">
          <Skeleton className="h-5 w-40" />
          <div className={CADRE}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid gap-2 border-t border-line px-4 py-3.5 first:border-t-0">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-40" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
