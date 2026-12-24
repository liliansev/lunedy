"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/pagination";
import { cn } from "cn";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react";

import { renduClonable } from "@/components/ui/rendu";

// Pagination (pied des listes découpées en pages) : numéros en mono, fantômes de 32 px, page courante enfoncée (pleine à
// l'encre, --cta, comme tout ce qui est enfoncé depuis le 2026-12-10) ; flèches en contour de 32 px, éteintes au bord de
// la liste (elles restent à leur place et focalisables). Au doigt, chaque cible fait 44 px. Pastilles, dans l'admin
// aussi. Avec `getHref`, les parties sont des liens : render={<Link />} pour Next.

type AvecClasse<P> = Omit<P, "className"> & { className?: string };

const CIBLE =
  "relative inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-[0.8125rem] leading-none font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow,opacity] duration-180 ease-fil select-none pointer-coarse:h-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const ETAPE =
  "size-8 border-line-strong bg-surface text-ink shadow-pose hover:border-control hover:bg-hover pointer-coarse:size-11 data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[disabled]:shadow-none";

function Pagination({ "aria-label": nom = "Pagination", className, ...props }: AvecClasse<React.ComponentProps<typeof Base.Pagination>>) {
  return <Base.Pagination aria-label={nom} className={cn("flex items-center", className)} {...props} />;
}

function PaginationList({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.PaginationList>>) {
  return <Base.PaginationList className={cn("flex items-center gap-1.5 pointer-coarse:gap-1", className)} {...props} />;
}

function PaginationItem({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.PaginationItem>>) {
  return <Base.PaginationItem className={cn("flex", className)} {...props} />;
}

function PaginationLink({ className, render, "aria-label": nom, page, ...props }: AvecClasse<React.ComponentProps<typeof Base.PaginationLink>>) {
  return (
    <Base.PaginationLink
      page={page}
      aria-label={nom ?? `Page ${page}`}
      render={renduClonable(render)}
      className={cn(
        CIBLE,
        "donnee min-w-8 px-2 text-ink-2 hover:bg-hover hover:text-ink pointer-coarse:min-w-11 data-[current]:border-transparent data-[current]:bg-cta data-[current]:text-on-cta data-[current]:shadow-none data-[current]:hover:bg-cta-survol data-[current]:hover:text-on-cta",
        className,
      )}
      {...props}
    />
  );
}

type EtapeProps = AvecClasse<React.ComponentProps<typeof Base.PaginationPrevious>>;

// Étapes : une flèche et un nom par défaut ; un texte passé en enfant les remplace.
function etape(Partie: React.ComponentType<React.ComponentProps<typeof Base.PaginationPrevious>>, Icone: React.ElementType, libelle: string) {
  return function Etape({ className, render, children, "aria-label": nom, ...props }: EtapeProps) {
    return (
      <Partie
        aria-label={nom ?? (children ? undefined : libelle)}
        render={renduClonable(render)}
        className={cn(CIBLE, ETAPE, children ? "w-auto gap-1.5 px-3" : null, className)}
        {...props}
      >
        {children ?? <Icone strokeWidth={1.75} aria-hidden="true" />}
      </Partie>
    );
  };
}

const PaginationPrevious = etape(Base.PaginationPrevious, ChevronLeftIcon, "Page précédente");
const PaginationNext = etape(Base.PaginationNext, ChevronRightIcon, "Page suivante");
const PaginationFirst = etape(Base.PaginationFirst, ChevronsLeftIcon, "Première page");
const PaginationLast = etape(Base.PaginationLast, ChevronsRightIcon, "Dernière page");

function PaginationEllipsis({ className, ...props }: AvecClasse<React.ComponentProps<typeof Base.PaginationEllipsis>>) {
  return <Base.PaginationEllipsis className={cn("donnee w-4 text-center text-ink-3", className)} {...props} />;
}

const createPaginationController = Base.createPaginationController;
const paginationRange = Base.paginationRange;

export type { PaginationController, PaginationPageChangeReason, PaginationRangeItem } from "@ui-sdk/react/pagination";

export {
  Pagination,
  PaginationList,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationFirst,
  PaginationLast,
  PaginationEllipsis,
  createPaginationController,
  paginationRange,
};
