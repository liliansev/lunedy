import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HAUTEUR_TITRE_POSTER, MARGES_ENTETE } from "@/components/eleve/gabarit";
import { cn } from "@/lib/utils";

// Même gabarit que la vitrine d'une offre : à gauche, l'en-tête sur la scène (titre, accroche, fil, faits), la
// présentation et le parcours ; à droite dès 1 000 px de contenu, la carte des formules, au même bord haut que l'en-tête.
// La scène est déjà là : pas de gris qui vire au noir.
export default function ChargementVitrine() {
  // Repères clairs sur la scène, dans les deux thèmes
  const surScene = "bg-on-canvas/10 dark:bg-on-canvas/10";
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <div className="grid items-start gap-carte @min-[1000px]:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-carte">
          <div className="trame-canevas grid min-h-[300px] overflow-hidden rounded-affiche border border-canvas-line">
            <div className={cn("@container flex min-w-0 flex-col gap-7", MARGES_ENTETE)}>
              {/* Titre et accroche (deux lignes au plus) : pas de surtitre */}
              <div className="grid gap-3">
                <Skeleton className={cn(HAUTEUR_TITRE_POSTER, "w-3/5", surScene)} />
                <Skeleton className={cn("h-4 w-80 max-w-full", surScene)} />
              </div>
              {/* Fil et légende, puis les faits (libellé et valeur) */}
              <div className="mt-auto grid gap-5">
                <div className="grid gap-2.5">
                  <Skeleton className={cn("h-3 w-full rounded-[4px]", surScene)} />
                  <Skeleton className={cn("h-3.5 w-56 max-w-full", surScene)} />
                </div>
                <div className="grid gap-y-2.5 border-t border-canvas-line pt-4 @min-[34rem]:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] @min-[34rem]:gap-x-6 @min-[34rem]:gap-y-3.5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="grid gap-1.5">
                      <Skeleton className={cn("h-3 w-16", surScene)} />
                      <Skeleton className={cn("h-4 w-28", surScene)} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="grid max-w-lecon gap-3.5">
            <Skeleton className="h-[26px] w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
        {/* Carte des formules : prix, fin des inscriptions, bouton */}
        <div className={cn(cardVariants(), "hidden gap-4 p-5 @min-[1000px]:col-start-2 @min-[1000px]:row-start-1 @min-[1000px]:grid")}>
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </div>
    </main>
  );
}
