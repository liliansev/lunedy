"use client";

import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Barre d'action collante de la vitrine au téléphone (sous 1 000 px de contenu, là où la carte d'inscription n'est pas
// à droite) : le prix d'appel (en Inter, chiffres tabulaires : un montant n'est pas en mono) et « Choisir ma formule », sous le pouce, pendant qu'on lit la présentation et ce
// qui est inclus. Elle s'efface tant que le prix et l'action de l'en-tête (#tarif) ou la carte des formules (#formules)
// sont à l'écran : jamais deux fois la même action sous les yeux, et la barre ne recouvre pas « Continuer vers le
// paiement ». Fond de carte et filet en haut, marge de la barre d'accueil d'iOS. Avant l'hydratation, elle est cachée
// (l'en-tête est en haut de page à l'arrivée). Sous 880 px, elle se pose sur la barre d'onglets de l'espace élève
// (--barre-onglets, sa hauteur, posée par components/eleve/barre-onglets-client.tsx), qui garde la marge d'iOS ; cachée,
// elle glisse derrière.
export function BarreVitrine({ prix, prixLu, action = "Choisir ma formule" }: { prix: string | null; prixLu: string | null; action?: string }) {
  const [cachee, setCachee] = useState(true);
  const barre = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cibles = ["tarif", "formules"].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => e !== null);
    if (!cibles.length) return;
    const visibles = new Set<Element>();
    // La barre (72 px) et, au téléphone, la barre d'onglets en dessous (l'écart de la barre au bas de l'écran) : une
    // cible n'est vue qu'au-dessus des deux.
    const onglets = barre.current ? Number.parseFloat(getComputedStyle(barre.current).bottom) || 0 : 0;
    const observateur = new IntersectionObserver(
      (entrees) => {
        for (const entree of entrees) {
          if (entree.isIntersecting) visibles.add(entree.target);
          else visibles.delete(entree.target);
        }
        setCachee(visibles.size > 0);
      },
      { rootMargin: `0px 0px -${72 + onglets}px 0px` },
    );
    for (const cible of cibles) observateur.observe(cible);
    return () => observateur.disconnect();
  }, []);

  return (
    <div
      ref={barre}
      aria-hidden={cachee || undefined}
      inert={cachee || undefined}
      // Visible : la bulle du chat d'aide se pose au-dessus (globals.css)
      data-barre-flottante={cachee ? undefined : ""}
      className={cn(
        "fixed inset-x-0 bottom-(--barre-onglets,0px) z-30 flex items-center justify-between gap-3 border-t border-line bg-surface px-page pt-3 pb-[max(12px,calc(env(safe-area-inset-bottom)-var(--barre-onglets,0px)))] shadow-flottant transition-[translate,opacity] duration-200 ease-fil min-[880px]:left-[232px] @min-[1000px]:hidden",
        cachee && "pointer-events-none translate-y-full opacity-0",
      )}
    >
      {prix ? (
        <p className="titre-carte min-w-0 text-pretty text-ink tabular-nums">
          <span aria-hidden="true">{prix}</span>
          {prixLu ? <span className="sr-only">{prixLu}</span> : null}
        </p>
      ) : (
        <span />
      )}
      <a href="#formules" className={cn(buttonVariants(), "flex-none")}>
        {action}
        <ArrowDown data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </a>
    </div>
  );
}
