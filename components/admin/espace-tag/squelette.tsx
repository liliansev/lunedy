import { Skeleton } from "@/components/ui/skeleton";

// Squelette de la page d'un groupe d'accès, aux mesures de la page rendue (pas de saut à l'arrivée des données) : servi par
// loading.tsx pendant la navigation, puis par la limite <Suspense> de la page le temps de lire la session et la base.
// En-tête, la rangée des volets, puis le volet Contenu à sa hauteur probable.
export function SqueletteEspaceTag() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement du groupe d’accès…
      </p>
      {/* En-tête : titre et compte, ligne de la clé, puis « Modifier » et le menu « … » (sous le titre au téléphone) */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3" aria-hidden="true">
        <div className="grid flex-[1_1_12rem] gap-2">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 @max-[560px]:h-11" />
          <Skeleton className="size-10 @max-[560px]:size-11" />
        </div>
      </div>
      {/* Rangée des volets (Contenu, Bootcamp, Élèves), puis le volet Contenu */}
      <div className="flex gap-4 border-b border-line pb-3" aria-hidden="true">
        {[64, 72, 48].map((l) => (
          <Skeleton key={l} className="h-5" style={{ width: l }} />
        ))}
      </div>
      <div className="overflow-hidden rounded-panneau" aria-hidden="true">
        <Skeleton className="rounded-none" style={{ height: 300 }} />
      </div>
    </>
  );
}
