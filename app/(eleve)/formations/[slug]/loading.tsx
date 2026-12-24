import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cn } from "@/lib/utils";

// Même gabarit que la page de la formation : titre de page, sous-titre, ligne d'avancée, bouton dessous, puis le
// programme (une ligne par module). « Ce qui reste », qui ne s'affiche que pour
// un livrable ou un live, n'est pas réservé.
export default function ChargementFormation() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <div className="grid justify-items-start gap-5">
        <div className="grid w-full gap-2">
          <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-3/5")} />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-3.5 w-64 max-w-full" />
        <Skeleton className="h-12 w-full rounded-full @min-[560px]:w-56" />
      </div>

      <div className="grid gap-3.5 pt-1">
        <Skeleton className="h-[26px] w-32" />
        <div className={cn(cardVariants(), "grid p-3 sm:p-4")}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-b-0">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
