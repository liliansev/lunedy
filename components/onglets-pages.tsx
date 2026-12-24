"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@/components/ui/scroll-area";

export type OngletPage = {
  href: string;
  libelle: string;
  // Point d'accent de 6 px : du travail attend sur cette page (sections de l'administration). Le nombre n'est dit
  // qu'aux lecteurs d'écran (`pointLu`), jamais écrit à côté du libellé.
  point?: boolean;
  pointLu?: string;
};

// Rangée d'onglets en tête d'une page qui en regroupe plusieurs : sections de l'administration (components/admin/onglets-section.tsx)
// et « Mon compte » de l'élève (app/(eleve)/compte/layout.tsx). Chaque onglet est un lien (chaque page garde son
// adresse), la page ouverte porte aria-current="page". Même dessin que les onglets de UI SDK (components/ui/tabs.tsx) :
// 46 px, 15 px, encre 3 au repos, souligné de 2 px à l'encre (`--cta`) et 600 sur la page ouverte, sans que la largeur
// bouge. Le texte du premier onglet s'aligne sur le bord de la page (marge négative de la largeur d'un onglet). Au
// téléphone, la rangée défile seule, avec un fondu du côté caché, et l'onglet ouvert vient dans la vue. Le filet sous la
// rangée et la largeur sont posés par l'appelant.
export function RangeeOnglets({ onglets }: { onglets: OngletPage[] }) {
  const chemin = usePathname();
  const ouvert = useRef<HTMLAnchorElement>(null);

  // L'onglet ouvert dans la vue, sans faire défiler la page (la rangée défile seule au téléphone)
  useEffect(() => {
    const lien = ouvert.current;
    const zone = lien?.closest("[data-defileur]");
    if (!lien || !(zone instanceof HTMLElement)) return;
    const gauche = lien.offsetLeft - 24;
    const droite = lien.offsetLeft + lien.offsetWidth + 24;
    if (gauche < zone.scrollLeft) zone.scrollLeft = gauche;
    else if (droite > zone.scrollLeft + zone.clientWidth) zone.scrollLeft = droite - zone.clientWidth;
  }, [chemin]);

  return (
    <ScrollArea fondu="x" className="-mx-2">
      <ScrollAreaViewport data-defileur="" className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ScrollAreaContent>
          <ul className="flex w-max min-w-full items-stretch gap-0.5 sm:gap-2">
            {onglets.map((onglet) => {
              const actif = onglet.href === chemin;
              return (
                <li key={onglet.href} className="flex">
                  <Link
                    ref={actif ? ouvert : undefined}
                    href={onglet.href}
                    aria-current={actif ? "page" : undefined}
                    className="anneau-dedans group/onglet relative inline-flex h-[46px] items-center gap-1.5 px-2 text-[0.9375rem] whitespace-nowrap text-ink-3 transition-colors duration-150 ease-fil hover:text-ink focus-clavier:rounded-md active:text-ink active:duration-0 aria-[current=page]:font-semibold aria-[current=page]:text-ink after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors after:duration-150 aria-[current=page]:after:bg-cta"
                  >
                    {/* Deux couches : la largeur en 600 (invisible) et le libellé à la graisse de l'onglet */}
                    <span className="grid *:col-start-1 *:row-start-1">
                      <span aria-hidden="true" className="invisible font-semibold">
                        {onglet.libelle}
                      </span>
                      <span>{onglet.libelle}</span>
                    </span>
                    {onglet.point ? (
                      <>
                        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-marque-trait" />
                        {onglet.pointLu ? <span className="sr-only">{`, ${onglet.pointLu}`}</span> : null}
                      </>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </ScrollAreaContent>
      </ScrollAreaViewport>
    </ScrollArea>
  );
}
