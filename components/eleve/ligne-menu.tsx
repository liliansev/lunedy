"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { GABARIT, Texte } from "@/components/eleve/liste";
import { Menu, MenuContent, MenuTrigger, useAncreAuClic } from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// Ligne qui ouvre un menu, à poser dans une `Liste` : toute la ligne est le bouton, chevron vers le bas au bout (il se
// retourne menu ouvert). Le menu s'ouvre là où l'on a cliqué, coin haut gauche au point du clic, et se cale sous la
// ligne quand on l'ouvre au clavier. `occupe` remplace le chevron par l'anneau de chargement (un téléchargement lancé
// depuis le menu, déjà refermé). `nomMenu` complète le nom du bouton pour les lecteurs d'écran.
export function LigneMenu({
  visuel,
  titre,
  sous,
  menu,
  occupe = false,
  nomMenu,
}: {
  visuel?: ReactNode;
  titre: ReactNode;
  sous?: ReactNode;
  menu: ReactNode;
  occupe?: boolean;
  nomMenu?: string;
}) {
  const { ancre, surDeclencheur } = useAncreAuClic();
  return (
    <li>
      <Menu>
        <MenuTrigger
          {...surDeclencheur}
          aria-busy={occupe || undefined}
          className={cn(
            GABARIT,
            "group anneau-dedans w-full cursor-pointer text-left transition-colors duration-150 hover:bg-hover data-[open]:bg-hover",
            visuel ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]",
          )}
        >
          {visuel}
          <Texte titre={titre} sous={sous} />
          {occupe ? (
            <Spinner className="text-ink-3" />
          ) : (
            <ChevronDown
              className="size-4 text-ink-3 transition-[rotate,color] duration-200 ease-fil group-hover:text-ink group-data-[open]:rotate-180 group-data-[open]:text-ink"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          {nomMenu ? <span className="sr-only">, {nomMenu}</span> : null}
        </MenuTrigger>
        {/* À 12 px au moins des bords de l'écran : ouvert au point touché, il ne colle pas au bord du téléphone */}
        <MenuContent anchor={ancre} align="start" sideOffset={2} collisionPadding={12} className="w-max max-w-[min(340px,calc(100vw-2rem))]">
          {menu}
        </MenuContent>
      </Menu>
    </li>
  );
}
