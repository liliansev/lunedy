import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Pendant la navigation vers le bilan pédagogique et financier : l'en-tête et trois cadres, aux mêmes mesures.
export default function ChargementBpf() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 py-contenu sm:px-5">
      <p className="sr-only" role="status">
        Calcul du bilan pédagogique et financier…
      </p>
      <Skeleton className="h-5 w-36" aria-hidden="true" />
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      {[6, 7, 7].map((n, i) => (
        <div key={i} className="grid gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-48" />
          <div className={cn(cardVariants({ variant: "cadre" }), "grid gap-0 dark:border-line-strong")}>
            {Array.from({ length: n }, (_, j) => (
              <Skeleton key={j} className="m-3 h-5" />
            ))}
          </div>
        </div>
      ))}
    </main>
  );
}
