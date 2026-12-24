"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import {
  BARRE_BANDE,
  CENTRE_BARRE,
  COLONNE_PROGRAMME,
  FOND_BANDE,
  GRILLE_COMPACTE,
  GRILLE_LECON,
  MARGES_BANDE,
  MARGES_CLAIRE,
  MARGES_TITRE,
  PAGE_LECON,
  PROGRAMME_COLLE,
} from "@/components/lecon/gabarit";
import { Scene } from "@/components/scene";
import { Skeleton } from "@/components/ui/skeleton";
import type { TypeLecon } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

// Type des leçons déjà rencontrées dans la session (programme, « À suivre »), par adresse. Le squelette de la leçon
// prend ainsi la forme de la page qui va arriver : lecteur 16:9 et ses commandes pour une vidéo, titre de page pour les
// autres types, le programme dans sa colonne de droite (E-71, F-43). Mémoire du navigateur
// seulement : vidée au rechargement, sans conséquence.
const types = new Map<string, TypeLecon>();

// Retient le type des leçons affichées (ne rend rien).
export function RetenirTypes({ lecons }: { lecons: readonly (readonly [href: string, type: TypeLecon])[] }) {
  useEffect(() => {
    for (const [href, type] of lecons) types.set(href, type);
  }, [lecons]);
  return null;
}

// Squelette de la page de leçon, au gabarit de la page (mêmes classes, gabarit.ts). Type inconnu (première page
// ouverte, lien direct) : la forme d'une vidéo, le type le plus courant dans les formations réelles. L'adresse n'est
// connue qu'au rendu : la forme vidéo tient lieu d'attente au rendu préalable (Suspense, Next 16).
export function SqueletteLecon() {
  return (
    <Suspense fallback={<SqueletteVideo />}>
      <SqueletteSelonType />
    </Suspense>
  );
}

function SqueletteSelonType() {
  const type = types.get(usePathname());
  return type && type !== "VIDEO" ? <SqueletteCompacte /> : <SqueletteVideo />;
}

function BarreSquelette({ surBande = true }: { surBande?: boolean }) {
  return (
    <div className={cn("border-b", surBande ? "border-canvas-line" : "border-line")}>
      <div className={BARRE_BANDE}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 place-items-center">
            <Skeleton className="size-6 rounded-md" />
          </span>
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className={cn("h-3 w-24", CENTRE_BARRE)} />
        <div className="flex items-center justify-end gap-3">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-8 w-16 rounded-full @min-[560px]/lecon:w-36 @min-[1000px]/lecon:hidden" />
        </div>
      </div>
    </div>
  );
}

// Programme : la barre et son compte, le module de la leçon ouvert sur quatre leçons, puis un module replié, comme le
// programme qui arrive (il ouvre le module courant ; avant, trois modules fermés puis des leçons hors module).
function ProgrammeSquelette() {
  const enteteModule = (
    <div className="flex items-center gap-3 px-[18px] py-3.5">
      <Skeleton className="h-3.5 w-3/5" />
      <Skeleton className="ml-auto h-3 w-8" />
    </div>
  );
  return (
    <>
      <div className="flex items-center gap-2.5 border-b border-canvas-line px-[18px] py-4">
        <Skeleton className="h-1 flex-1" />
        <Skeleton className="h-3 w-16" />
      </div>
      {enteteModule}
      <div className="grid pb-2.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 px-[18px] py-2.5">
            <Skeleton className="size-5 rounded-chip" />
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="ml-auto h-3 w-8" />
          </div>
        ))}
      </div>
      <div className="border-t border-canvas-line">{enteteModule}</div>
    </>
  );
}

function LignesSquelette() {
  return (
    <div className="grid max-w-lecon gap-3">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}

// Colonne du programme, comme sur la page : fixe à droite dès 1 000 px, fond de la page, filet à gauche.
function ColonneSquelette() {
  return (
    <div className={COLONNE_PROGRAMME}>
      <div className={PROGRAMME_COLLE}>
        <ProgrammeSquelette />
      </div>
    </div>
  );
}

// Vidéo : l'image 16:9 puis la place des commandes (frise et rangée de boutons : 82 px, 86 px au doigt), comme le
// lecteur ; dessous, comme la page : le titre sous le lecteur seulement sous 700 px (il est sur l'image au-delà), puis
// la ligne des onglets avec les actions au bout (au-dessus des onglets sous 700 px) ; le programme dans sa colonne.
function SqueletteVideo() {
  return (
    <div className={cn("grid grid-cols-1 content-start", PAGE_LECON)}>
      <div className="min-w-0">
        <div className={FOND_BANDE}>
          <BarreSquelette />
          <div className={cn(GRILLE_LECON, MARGES_BANDE)}>
            <Scene trame={18} coins="panneau" className="w-full">
              <div className="aspect-video" />
              <div className="h-[82px] pointer-coarse:h-[86px]" />
            </Scene>
          </div>
        </div>
        <div className={cn(GRILLE_LECON, MARGES_CLAIRE)}>
          <div className="grid min-w-0 grid-cols-1 content-start gap-6">
            <Skeleton className="h-8 w-1/2 min-w-[200px] @min-[700px]/lecon:hidden" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line">
              <div className="flex h-[46px] min-w-0 basis-full items-center gap-6 px-3.5 @min-[700px]/lecon:flex-1 @min-[700px]/lecon:basis-0">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-14" />
              </div>
              <div className="flex gap-2 pb-1.5 @max-[699px]/lecon:order-first">
                <Skeleton className="h-10 w-44 rounded-full" />
              </div>
            </div>
            <LignesSquelette />
          </div>
        </div>
      </div>
      <ColonneSquelette />
    </div>
  );
}

// Leçon sans vidéo : la barre, puis le titre de la page, sa ligne de type et de durée et le contenu, à la mesure de la
// leçon ; le programme dans sa colonne (comme la page).
function SqueletteCompacte() {
  return (
    <div className={cn("grid grid-cols-1 content-start", PAGE_LECON)}>
      <div className="min-w-0">
        <BarreSquelette surBande={false} />
        <div className={cn(GRILLE_COMPACTE, MARGES_TITRE, "gap-y-6")}>
          <div className="grid gap-2.5">
            <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-3/5 min-w-[180px]")} />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <LignesSquelette />
        </div>
      </div>
      <ColonneSquelette />
    </div>
  );
}
