import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page des lives (2026-11-13) : titre et chapô, « Ajouter à mon agenda » à droite, le contrôle
// segmenté, puis les lignes avec leur tuile date. Sans lui, l'arrivée sur Lives passait par le squelette de l'accueil.
export default function ChargementLives() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des lives…
      </p>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3" aria-hidden="true">
        <div className="grid flex-[1_1_20rem] gap-2">
          <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,140px)]")} />
          <Skeleton className="h-5 w-[min(100%,340px)]" />
        </div>
        <Skeleton className="h-10 w-[212px] rounded-full" />
      </div>
      <Skeleton className="h-[38px] w-[300px] max-w-full rounded-controle" />
      <div className={cardVariants()} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[60px_minmax(0,1fr)] gap-5 border-t border-line px-ligne py-[18px] first:border-t-0">
            <Skeleton className="h-[71px] w-[60px] rounded-tuile" />
            <div className="grid content-start gap-2">
              <Skeleton className="h-[22px] w-28 rounded-full" />
              <Skeleton className="h-5 w-72 max-w-full" />
              <Skeleton className="h-3.5 w-40" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
