import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que l'espace d'un tag : titre et ligne mono, bande du prochain live, puis la liste des lives (tuile
// date et texte) et, à droite dès 1 000 px de contenu, la carte du sujet de projet (le cas d'un bootcamp ; sans sujet
// demandé, la liste prend la largeur). Formations et livrables viennent après la liste, sous le premier écran.
export default function ChargementEspace() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de l’espace…
      </p>
      <div className="grid gap-2">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,420px)]")} />
        <Skeleton className="h-5 w-[min(100%,520px)]" />
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>

      {/* Bande du prochain live, sur la scène : tuile date, surtitre et titre, actions à droite dès 700 px (dessous, sur
          toute la largeur, avant) */}
      <div className="trame-canevas grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-panneau border border-canvas-line px-[18px] py-3.5 @min-[700px]:grid-cols-[60px_minmax(0,1fr)_auto]">
        <Skeleton className="h-[71px] w-[60px] rounded-tuile bg-on-canvas/10 dark:bg-on-canvas/10" />
        <div className="grid gap-2">
          <Skeleton className="h-3 w-48 bg-on-canvas/10 dark:bg-on-canvas/10" />
          <Skeleton className="h-4 w-64 max-w-full bg-on-canvas/10 dark:bg-on-canvas/10" />
        </div>
        <Skeleton className="col-span-full h-10 w-44 rounded-full bg-on-canvas/10 @min-[700px]:col-span-1 @min-[700px]:col-start-3 dark:bg-on-canvas/10" />
      </div>

      <div className="grid items-start gap-carte @min-[1000px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className={cn(cardVariants(), "gap-3 px-5 pt-[18px] pb-5 @min-[1000px]:col-start-2 @min-[1000px]:row-start-1")}>
          <Skeleton className="h-6 w-52" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-24 w-full rounded-controle" />
          <Skeleton className="h-40 w-full rounded-controle" />
          <Skeleton className="h-10 w-44 rounded-full" />
        </div>
        <div className="grid min-w-0 gap-3.5 @min-[1000px]:col-start-1 @min-[1000px]:row-start-1">
          <Skeleton className="h-[26px] w-24" />
          <div className={cardVariants()}>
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
        </div>
      </div>
    </main>
  );
}
