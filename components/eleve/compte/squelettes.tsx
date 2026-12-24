import type { ReactNode } from "react";
import { GABARIT } from "@/components/eleve/liste";
import { Card, cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Squelettes des onglets de « Mon compte » (2026-12-11). Le titre et la rangée d'onglets restent affichés (layout) : un
// onglet ne remplace que son contenu, aux hauteurs de ce qu'il montre (champs du profil, lignes d'une liste, interrupteurs,
// bouton).

export function ChargementOnglet({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 content-start gap-carte" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      {children}
    </div>
  );
}

// Phrase d'une ligne sous les onglets (TeteOnglet) ou titre de section et sa phrase (Section)
export function SqueletteTete({ titre = false }: { titre?: boolean }) {
  if (!titre) return <Skeleton className="-mb-2 h-4 w-56 max-w-full" />;
  return (
    <div className="grid gap-1.5">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-4 w-56 max-w-full" />
    </div>
  );
}

// Lignes de liste (Liste, components/eleve/liste.tsx) : visuel de 36 px, titre et seconde ligne
export function SqueletteListe({ lignes, droite = false }: { lignes: number; droite?: boolean }) {
  return (
    <div className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden")} aria-hidden="true">
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className={cn(GABARIT, "grid-cols-[auto_minmax(0,1fr)_auto]")}>
          <Skeleton className="size-9 rounded-tuile" />
          <div className="grid gap-1.5">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-4 w-28" />
          </div>
          {droite ? <Skeleton className="h-8 w-28 rounded-full" /> : <span />}
        </div>
      ))}
    </div>
  );
}

type Forme = "champ" | "preference" | "bouton" | "adresse";

function Ligne({ forme }: { forme: Forme }) {
  const cadre = "border-t border-line px-5 py-4 first:border-t-0";
  if (forme === "preference") {
    return (
      <div className={cn(cadre, "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4")}>
        <div className="grid gap-1.5">
          <Skeleton className="h-5 w-60 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-[22px] w-[38px] rounded-full" />
      </div>
    );
  }
  if (forme === "bouton") {
    return (
      <div className={cadre}>
        <Skeleton className="h-10 w-52 rounded-full" />
      </div>
    );
  }
  if (forme === "adresse") {
    return (
      <div className={cn(cadre, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4")}>
        <div className="grid gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-5 w-52 max-w-full" />
        </div>
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
    );
  }
  return (
    <div className={cn(cadre, "grid gap-4")}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-10 w-32 rounded-full" />
    </div>
  );
}

export function SqueletteCarte({ lignes }: { lignes: Forme[] }) {
  return (
    <Card className="gap-0 py-0" aria-hidden="true">
      {lignes.map((forme, i) => (
        <Ligne key={i} forme={forme} />
      ))}
    </Card>
  );
}
