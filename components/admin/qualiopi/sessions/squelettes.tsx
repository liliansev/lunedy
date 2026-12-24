import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes des pages des sessions, aux mesures des pages servies (en-tête, filtres ou onglets, cadre de liste).

export function SqueletteListeSessions() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des sessions…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <Skeleton className="h-10 w-44 @max-[560px]:size-9" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-72 max-w-full rounded-controle" />
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid gap-2 border-t border-line px-ligne py-4 first:border-t-0">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-4 w-72 max-w-full" />
              <Skeleton className="h-3 w-80 max-w-full" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function SqueletteSession() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la session…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-8 w-72 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="size-10 @max-[560px]:size-9" />
        </div>
        <div className="flex gap-4 overflow-hidden border-b border-line pb-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-5 w-24" />
          ))}
        </div>
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-t border-line px-ligne py-3 first:border-t-0">
              <div className="grid gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-72 max-w-full" />
              </div>
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
