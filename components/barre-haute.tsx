import type { ReactNode } from "react";
import { type ProprietesBarre, ContenuBarre } from "@/components/barre-laterale";
import { classesBarre } from "@/components/fond-barre";
import { Logo } from "@/components/logo";
import { TiroirNavigation } from "@/components/tiroir-navigation";
import { cn } from "@/lib/utils";

// Barre haute sous 880 px de large, au fond de la barre latérale (blanche pour l'élève, noire pour l'administration).
// Élève (2026-11-19) : le logo seul (glyphe et mot, aligné sur la marge de la page), sur 52 px ; le menu, la recherche,
// l'accueil et les lives sont dans la barre d'onglets du bas (components/eleve/barre-onglets.tsx). Administration :
// bouton du menu (la barre latérale en tiroir, avec les mêmes liens et le compte), logo (le glyphe seul sous 520 px) et,
// à droite, `rechercheTelephone` (la palette de l'administration, components/admin/recherche/recherche-admin.tsx), sur
// 60 px.
// `aDroite` : ce qui se range au bord droit dans les deux espaces (« Voir en tant que », pour un admin).
export function BarreHaute({ rechercheTelephone, aDroite, ...proprietes }: ProprietesBarre & { rechercheTelephone?: ReactNode; aDroite?: ReactNode }) {
  const eleve = proprietes.variante === "eleve";
  return (
    <header className={cn("sticky top-0 z-40 border-b border-line min-[880px]:hidden", classesBarre(proprietes.variante))}>
      {eleve ? (
        <div className="flex h-[52px] items-center px-page">
          <Logo href="/" />
          {aDroite ? <span className="-mr-2.5 ml-auto flex">{aDroite}</span> : null}
        </div>
      ) : (
        <div className="flex h-[60px] items-center gap-1.5 px-2 sm:px-3">
          <TiroirNavigation variante={proprietes.variante}>
            <ContenuBarre {...proprietes} />
          </TiroirNavigation>
          <Logo compact href="/admin" />
          {rechercheTelephone || aDroite ? (
            <span className="ml-auto flex">
              {aDroite}
              {rechercheTelephone}
            </span>
          ) : null}
        </div>
      )}
    </header>
  );
}
