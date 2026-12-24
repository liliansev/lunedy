import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes de l'espace formateur, aux mesures des pages servies (en-tête, groupes de sessions, onglets et cadres).

function CadreLignes({ lignes = 3 }: { lignes?: number }) {
  return (
    <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="grid gap-1.5 border-t border-line px-ligne py-3 first:border-t-0">
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-3 w-80 max-w-full" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
      ))}
    </div>
  );
}

export function SqueletteMesSessions() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de vos sessions…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-2 h-4 w-24" />
        <CadreLignes lignes={2} />
      </div>
    </>
  );
}

export function SqueletteSessionFormateur() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la session…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-10 w-80 max-w-full rounded-controle" />
        <CadreLignes lignes={3} />
      </div>
    </>
  );
}

export function SqueletteMonProfil() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de votre profil…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-[640px] w-full rounded-panneau" />
      </div>
    </>
  );
}
