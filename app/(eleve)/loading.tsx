import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HAUTEUR_TITRE_PAGE, MARGES_AFFICHE } from "@/components/eleve/gabarit";
import { cn } from "@/lib/utils";

// Même gabarit que l'accueil (salutation, affiche « Reprendre », liste « Mes formations ») : aucun décalage quand le
// contenu arrive, et l'affiche est déjà sur la scène. La bande du prochain live, qui ne s'affiche pas toujours, n'est
// pas réservée.
export default function ChargementAccueil() {
  // Repères sur la scène, dans les deux thèmes
  const surScene = "bg-on-canvas/10 dark:bg-on-canvas/10";
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,420px)]")} />

      {/* Affiche « Reprendre » : texte à gauche et bouton à droite dès 640 px, bouton pleine largeur en dessous. */}
      <div className="trame-canevas overflow-hidden rounded-affiche border border-canvas-line">
        <div className={cn("@container grid gap-5 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-end @min-[640px]:gap-10", MARGES_AFFICHE)}>
          {/* Titre de la leçon, puis où elle se trouve et sa mesure (pas de surtitre) */}
          <div className="grid gap-1.5">
            <Skeleton className={cn("h-[31px] w-3/5", surScene)} />
            <Skeleton className={cn("h-3.5 w-64 max-w-full", surScene)} />
            <Skeleton className={cn("h-3.5 w-44 max-w-full", surScene)} />
          </div>
          <Skeleton className={cn("h-12 w-full rounded-full @min-[640px]:w-56", surScene)} />
        </div>
      </div>

      <div className="grid gap-3 pt-2">
        <Skeleton className="h-[26px] w-48" />
        <div className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden")}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-15 items-center justify-between gap-4 px-5 py-3">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3.5 w-40" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
