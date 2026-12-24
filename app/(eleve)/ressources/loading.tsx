import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page des ressources : titre, chapô, puis une formation avec ses fichiers.
export default function ChargementRessources() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des ressources…
      </p>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,220px)]")} />
        <Skeleton className="h-5 w-[min(100%,320px)]" />
      </div>
      <div className="grid gap-3 pt-2" aria-hidden="true">
        <Skeleton className="h-[26px] w-48" />
        <div className={cn(cardVariants(), "grid overflow-hidden")}>
          <Skeleton className="mx-5 mt-4 mb-2 h-3.5 w-40" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-[36px_minmax(0,1fr)] items-center gap-3 px-5 py-2.5">
              <Skeleton className="size-9 rounded-md" />
              <div className="grid gap-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3.5 w-3/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
