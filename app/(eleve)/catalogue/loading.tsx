import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page du catalogue : titre et chapô, puis une offre par ligne (scène à gauche, premières étapes
// du parcours à droite dès 760 px, en colonne en dessous). La scène est déjà là : pas de gris qui vire au noir.
export default function ChargementCatalogue() {
  const surScene = "bg-on-canvas/10 dark:bg-on-canvas/10";
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement du catalogue…
      </p>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,200px)]")} />
        <Skeleton className="h-5 w-[min(100%,300px)]" />
      </div>
      <div className="grid gap-4" aria-hidden="true">
        {[0, 1].map((i) => (
          <div
            key={i}
            className={cn(
              cardVariants(),
              "grid grid-cols-[minmax(0,1fr)] @min-[760px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @min-[760px]:grid-rows-[1fr_auto]",
            )}
          >
            <div className="trame-canevas flex min-h-[164px] flex-col justify-between gap-5 px-5 pt-[18px] pb-4 @min-[760px]:row-span-2 @min-[760px]:min-h-[208px] @min-[760px]:px-6 @min-[760px]:pt-6">
              <div className="grid gap-2">
                <Skeleton className={cn("h-7 w-3/5", surScene)} />
                <Skeleton className={cn("h-3.5 w-32", surScene)} />
              </div>
              <Skeleton className={cn("h-3 w-full rounded-[4px]", surScene)} />
            </div>
            <div className="grid content-start gap-2.5 px-5 pt-4 pb-[18px] @min-[760px]:gap-4 @min-[760px]:px-6 @min-[760px]:pt-5">
              <div className="hidden gap-2.5 @min-[760px]:grid">
                {[0, 1, 2].map((j) => (
                  <Skeleton key={j} className="h-4 w-full" />
                ))}
              </div>
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 @min-[760px]:px-6">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-24" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
