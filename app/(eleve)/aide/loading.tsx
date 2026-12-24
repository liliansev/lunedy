import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page d'aide : le titre seul, le texte posé sur le papier (pas dans une carte) puis le formulaire
// « Proposer un sujet de vidéo » et, à côté dès 900 px de contenu, la carte du contact.
export default function ChargementAide() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,160px)]")} />
      <div className="grid items-start gap-carte @min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]" aria-hidden="true">
        <div className="grid gap-3 @min-[900px]:col-start-1 @min-[900px]:row-start-1">
          <Skeleton className="h-6 w-56 max-w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="mt-3 h-6 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <Card className="gap-2 px-5 py-4 @min-[900px]:col-start-2 @min-[900px]:row-span-2 @min-[900px]:row-start-1">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-5 w-44" />
        </Card>
        <div className="grid gap-3 pt-2 @min-[900px]:col-start-1 @min-[900px]:row-start-2">
          <Skeleton className="h-6 w-64 max-w-full" />
          <Card className="gap-3 px-5 py-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-10 w-52 rounded-full" />
          </Card>
        </div>
      </div>
    </main>
  );
}
