import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelette de la page Équipe, aux mesures de la page servie : en-tête (deux boutons), puis les formateurs, les jurés et
// les administrateurs.
export function SqueletteEquipe() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de l’équipe…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <Skeleton className="h-8 w-32" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-40 @max-[560px]:size-11" />
            <Skeleton className="h-10 w-48 @max-[560px]:size-11" />
          </div>
        </div>
        {[2, 1, 1].map((n, g) => (
          <div key={g} className="grid gap-2.5">
            <Skeleton className="h-5 w-28" />
            <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
              {Array.from({ length: n }, (_, i) => (
                <div key={i} className="grid gap-2 border-t border-line px-ligne py-3.5 first:border-t-0">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-72 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
