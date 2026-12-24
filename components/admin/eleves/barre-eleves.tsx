"use client";

import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/admin/controles";
import { cn } from "@/lib/utils";

// Au téléphone, une ligne au repos. Les critères restent montés quand on replie la barre.
// Sur écran large la recherche et les filtres sont toujours disponibles au clavier.
export function BarreEleves({
  recherche,
  acces,
  children,
  nombreFiltres,
  sansFiltres,
}: {
  recherche: ReactNode;
  acces: ReactNode;
  children: ReactNode;
  nombreFiltres: number;
  sansFiltres: string;
}) {
  const [ouvert, setOuvert] = useState(nombreFiltres > 0);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-3">
      <div className="flex min-w-0 flex-[1_1_100%] items-center gap-2 @min-[560px]:contents">
        {recherche}
        <Button
          variant="outline"
          className="h-11 gap-1.5 @min-[560px]:hidden"
          aria-expanded={ouvert}
          aria-controls="filtres-eleves"
          onClick={() => setOuvert(!ouvert)}
        >
          <SlidersHorizontal strokeWidth={1.75} aria-hidden="true" />
          Filtres
          {nombreFiltres > 0 ? <span className="text-accent-text tabular-nums">{nombreFiltres}</span> : null}
        </Button>
      </div>
      <div
        id="filtres-eleves"
        className={cn("flex w-full min-w-0 flex-wrap items-center gap-2 @min-[560px]:contents", !ouvert && "@max-[560px]:hidden")}
      >
        {children}
        <div className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {acces}
          {nombreFiltres > 0 ? (
            <Link href={sansFiltres} scroll={false} className="texte-meta inline-flex min-h-11 items-center font-medium text-accent-text hover:underline">
              Effacer les filtres
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
