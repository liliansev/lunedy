import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page /recherche : titre, champ et bouton, nombre de résultats, puis le nom de la première formation
// et une carte de lignes (icône, situation, titre, passage de deux lignes).
export default function ChargementRecherche() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Recherche en cours…
      </p>
      <div className="grid gap-4">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,220px)]")} />
        <div className="flex max-w-page-formulaire flex-wrap items-center gap-2.5">
          <Skeleton className="h-10 min-w-0 flex-1 basis-[12rem] rounded-controle" />
          <Skeleton className="h-10 w-[118px] rounded-full" />
        </div>
      </div>
      <div className="grid gap-3">
        <Skeleton className="h-[18px] w-48" />
        <Skeleton className="mt-2 h-5 w-40" />
        <Card className="gap-0 py-0" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-start gap-3.5 border-t border-line px-5 py-4 first:border-t-0">
              <Skeleton className="size-8 shrink-0 rounded-[10px]" />
              <div className="grid min-w-0 flex-1 gap-2">
                <Skeleton className="h-3 w-40 max-w-full" />
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
            </div>
          ))}
        </Card>
      </div>
    </main>
  );
}
