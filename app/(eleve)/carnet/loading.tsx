import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que « Mes notes » : titre, chapô, onglets, puis une leçon avec ses notes.
export default function ChargementCarnet() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de vos notes…
      </p>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,240px)]")} />
        <Skeleton className="h-5 w-[min(100%,340px)]" />
      </div>
      <div className="grid gap-4" aria-hidden="true">
        <div className="flex h-[46px] items-center gap-6 border-b border-line">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className={cn(cardVariants(), "grid overflow-hidden")}>
          <div className="grid gap-1.5 px-5 pt-4 pb-3">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3.5 w-1/4" />
          </div>
          {[0, 1].map((i) => (
            <div key={i} className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-3 border-t border-line px-5 py-3">
              <Skeleton className="h-7 w-14 rounded-md" />
              <div className="grid gap-1.5">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
