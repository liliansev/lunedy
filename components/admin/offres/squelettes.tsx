import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes des pages Offres, aux mesures des pages rendues (pas de saut à l'arrivée des données) : servis par
// loading.tsx pendant la navigation, puis par la limite <Suspense> de la page le temps de lire la session et la base.

export const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Liste : en-tête (titre, phrase d'une ligne, contrôle segmenté « Actives » / « Archivées »), puis une carte par offre au
// téléphone, un tableau dès 760 px de contenu.
export function SqueletteOffres() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des offres…
      </p>
      <div className="grid gap-y-5" aria-hidden="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-[min(100%,560px)]" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-56 rounded-controle" />
      </div>
      <div className={CADRE} aria-hidden="true">
        <div className="hidden h-10 border-b border-line bg-surface-2 @min-[760px]:block" />
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="grid gap-2.5 border-b border-line px-ligne py-3.5 last:border-b-0 @min-[760px]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] @min-[760px]:items-center"
          >
            <div className="grid gap-1.5">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            {[0, 1, 2].map((j) => (
              <Skeleton key={j} className="h-3.5 w-24" />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

// Page d'une offre : en-tête, puis, dès 860 px de contenu, le rail des étapes (six étapes, « Suivre » et ses deux vues)
// à gauche et l'étape à droite (titre, phrase d'une ligne, carte, pied) ; plus étroit, la barre « Étape 1 sur 6 » au-dessus
// de l'étape. Mêmes grilles et mêmes hauteurs que components/admin/offres/etapes.tsx.
export function SqueletteOffre() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de l’offre…
      </p>
      {/* En-tête : titre (30 px, 26 au téléphone, où le nombre d'inscrits passe dessous) et ligne d'état (18 px) */}
      <div className="grid gap-1" aria-hidden="true">
        <div className="grid gap-0.5">
          <Skeleton className="h-[26px] w-64 max-w-full @min-[860px]:h-[30px]" />
          <div className="flex h-5 items-center @min-[560px]:hidden">
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <div className="flex h-[18px] items-center">
          <Skeleton className="h-3.5 w-[min(100%,300px)]" />
        </div>
      </div>
      <div className="grid gap-5 @min-[860px]:grid-cols-[228px_minmax(0,1fr)] @min-[860px]:items-start @min-[860px]:gap-8" aria-hidden="true">
        <Skeleton className="h-11 w-full @min-[860px]:hidden" />
        {/* Rail : six étapes de 54 px (nœud, titre, résumé), puis « Suivre » et ses deux vues de 44 px */}
        <div className="hidden gap-4 @min-[860px]:grid">
          <div className="grid gap-0.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex h-[54px] items-center gap-3 px-2.5">
                <Skeleton className="size-6 flex-none rounded-[7px]" />
                <div className="grid flex-1 gap-1.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-1">
            <div className="flex h-[15px] items-center px-2.5">
              <Skeleton className="h-2.5 w-14" />
            </div>
            {[0, 1].map((i) => (
              <div key={i} className="flex h-11 items-center gap-3 px-2.5">
                <Skeleton className="size-6 flex-none rounded-[7px]" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            ))}
          </div>
        </div>
        {/* Étape : titre (ordinateur ; au téléphone, la barre des étapes le dit), phrase d'une ligne, carte, pied */}
        <div className="grid min-w-0 gap-4">
          <div className="grid gap-1">
            <Skeleton className="hidden h-[26px] w-40 @min-[860px]:block" />
            <div className="flex h-[18px] items-center">
              <Skeleton className="h-3.5 w-[min(100%,380px)]" />
            </div>
          </div>
          {/* Coins de panneau (18 px) par le parent : cn() ne sait pas que rounded-panneau remplace le rayon du squelette */}
          <div className="overflow-hidden rounded-panneau">
            <Skeleton className="h-[300px] rounded-none" />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-4">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-32" />
          </div>
        </div>
      </div>
    </>
  );
}
