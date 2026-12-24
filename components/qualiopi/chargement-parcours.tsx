import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes des pages du parcours : la liste des sessions (titre, puis une carte : en-tête, prochaine étape, étapes) et une page d'étape (lien de
// retour, titre, chapô, puis le contenu dans une carte).

export function ChargementListeParcours() {
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,260px)]")} />
      <div className={cn(cardVariants(), "gap-0 px-5 pt-5 pb-4 sm:px-6")} aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <div className="py-4">
          <Skeleton className="h-10 w-56 rounded-full" />
        </div>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-3 border-t border-line py-3">
            <Skeleton className="size-6 rounded-full" />
            <div className="grid gap-1.5">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

export function ChargementEtape() {
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <Skeleton className="h-5 w-32" />
      <div className="grid gap-2">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,420px)]")} />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div className={cn(cardVariants(), "gap-4 px-5 py-5 sm:px-6")} aria-hidden="true">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-44 rounded-full" />
      </div>
    </main>
  );
}
