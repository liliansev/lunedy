"use client";

import * as React from "react";
import * as Base from "@ui-sdk/react/carousel";
import { cn } from "@/lib/utils";

// Carrousel (« À découvrir » de l'accueil) : une rangée de cartes qui défile et s'aimante, au doigt, à la molette, au
// clavier (flèches dans la zone) et par Précédent / Suivant. Au téléphone une carte et le bord de la suivante, puis deux
// puis trois selon la largeur du conteneur le plus proche (@container) ; 16 px entre les cartes. Les cartes hors de la
// vue sont inertes. Précédent et Suivant : boutons ronds de 32 px à contour (44 px au doigt), estompés au bout.
// Indicateurs : points de 8 px, l'actuel s'allonge en encre (jaune en sombre).
// Composition : <Carousel aria-label="…"> <CarouselViewport> <CarouselContent> <CarouselItem>…</CarouselItem> …
// </CarouselContent> </CarouselViewport> <CarouselPrevious aria-label="Précédent">…</CarouselPrevious> <CarouselNext …>
// </Carousel>. Pages de plusieurs cartes : slidesPerPage="auto".

function Carousel({ className, ...props }: Omit<React.ComponentProps<typeof Base.Carousel>, "className"> & { className?: string }) {
  return <Base.Carousel className={cn("relative grid gap-3", className)} {...props} />;
}

// Bêta UI SDK : quand la zone change de taille, le navigateur recale le défilement avant que le carrousel n'ait repris ses mesures. Il vise alors une
// position de l'ancienne mise en page, ne l'atteint pas et se rappelle sans fin (« Maximum call stack size exceeded » avec les animations réduites).
// Les défilements reçus entre le changement de taille et sa mesure ne lui parviennent donc pas : la mesure qui suit le recale. Un défilement ne
// remonte pas mais il descend, d'où l'écoute en capture sur le parent.
function sansDefilementPerime(zone: HTMLElement) {
  let largeur = zone.clientWidth;
  let hauteur = zone.clientHeight;
  const mesure = new ResizeObserver(() => {
    largeur = zone.clientWidth;
    hauteur = zone.clientHeight;
  });
  mesure.observe(zone);
  const taire = (e: Event) => {
    if (e.target === zone && (zone.clientWidth !== largeur || zone.clientHeight !== hauteur)) e.stopPropagation();
  };
  const dessus: Node = zone.parentElement ?? zone.ownerDocument;
  dessus.addEventListener("scroll", taire, true);
  dessus.addEventListener("scrollend", taire, true);
  return () => {
    mesure.disconnect();
    dessus.removeEventListener("scroll", taire, true);
    dessus.removeEventListener("scrollend", taire, true);
  };
}

function CarouselViewport({ className, ref, ...props }: Omit<React.ComponentProps<typeof Base.CarouselViewport>, "className"> & { className?: string }) {
  const relier = React.useCallback(
    (el: HTMLDivElement | null) => {
      const finir = el ? sansDefilementPerime(el) : undefined;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
      return () => {
        finir?.();
        if (typeof ref === "function") ref(null);
        else if (ref) ref.current = null;
      };
    },
    [ref],
  );
  return (
    <Base.CarouselViewport
      ref={relier}
      // scroll-p-1 : la marge de 4 px qui laisse voir l'anneau et l'ombre des cartes compte dans l'aimantation, sinon la première carte se cale
      // contre le bord de la zone, 4 px à gauche du titre.
      className={cn(
        "anneau-dedans -m-1 scroll-p-1 rounded-xl p-1 [scrollbar-width:none] data-dragging:cursor-grabbing [&::-webkit-scrollbar]:hidden",
        className,
      )}
      {...props}
    />
  );
}

function CarouselContent({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselContent>, "className"> & { className?: string }) {
  return <Base.CarouselContent className={cn("flex gap-4 data-vertical:flex-col", className)} {...props} />;
}

function CarouselItem({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselItem>, "className"> & { className?: string }) {
  return (
    <Base.CarouselItem
      className={cn("min-w-0 basis-[85%] @min-[640px]:basis-[calc((100%-1rem)/2)] @min-[960px]:basis-[calc((100%-2rem)/3)] [&>*]:h-full", className)}
      {...props}
    />
  );
}

const PAS =
  "relative cible-tactile inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-ink shadow-pose transition-[background-color,border-color,opacity] duration-180 ease-fil hover:border-control hover:bg-hover active:bg-hover active:duration-0 data-disabled:opacity-40 data-disabled:shadow-none data-disabled:hover:border-line-strong data-disabled:hover:bg-surface [&_svg]:size-4 [&_svg]:shrink-0";

function CarouselPrevious({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselPrevious>, "className"> & { className?: string }) {
  return <Base.CarouselPrevious className={cn(PAS, className)} {...props} />;
}

function CarouselNext({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselNext>, "className"> & { className?: string }) {
  return <Base.CarouselNext className={cn(PAS, className)} {...props} />;
}

function CarouselIndicatorGroup({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselIndicatorGroup>, "className"> & { className?: string }) {
  return <Base.CarouselIndicatorGroup className={cn("flex items-center justify-center gap-1.5", className)} {...props} />;
}

function CarouselIndicator({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselIndicator>, "className"> & { className?: string }) {
  return (
    <Base.CarouselIndicator
      className={cn(
        // Bêta UI SDK : data-selected est posé vide, la variante data-selected: de shadcn attend « true ».
        "anneau-dedans relative cible-tactile h-2 w-2 rounded-full bg-line-strong transition-[width,background-color] duration-200 ease-fil hover:bg-ink-3 data-[selected]:w-5 data-[selected]:bg-cta",
        className,
      )}
      {...props}
    />
  );
}

function CarouselPlayToggle({ className, ...props }: Omit<React.ComponentProps<typeof Base.CarouselPlayToggle>, "className"> & { className?: string }) {
  return <Base.CarouselPlayToggle className={cn(PAS, className)} {...props} />;
}

export {
  Carousel,
  CarouselViewport,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  CarouselIndicatorGroup,
  CarouselIndicator,
  CarouselPlayToggle,
};
