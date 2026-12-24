"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

// Onglets : 46 px, 15 px, filet sous la liste, encre 3 au repos, soulignés de 2 px en encre quand actifs (jaune en
// sombre ; texte en encre, 600). Un compte éventuel suit le libellé, en mono (« Questions 2 »), jamais dans le texte du
// libellé. Le libellé actif passe en 600 sans pousser ses voisins (largeur réservée, pour un libellé texte). Le
// soulignement a la largeur du libellé, et le texte du premier onglet est aligné sur le texte qui l'entoure : la liste
// déborde de la marge d'un onglet (--onglet-marge, 8 px) de chaque côté (alignement="texte", défaut). Une liste posée
// en barre, avec son fond et sa marge intérieure (px-…), garde ses bords : alignement="cadre". Au téléphone, la liste
// défile seule : elle est posée dans une zone de défilement (components/ui/scroll-area.tsx) qui l'efface sur 24 px du
// côté caché ; un onglet atteint au clavier ou touché vient dans la vue hors du fondu. Focus clavier : anneau encre
// vers l'intérieur (la zone qui défile rognerait un anneau extérieur).

function Tabs<A extends string = string>({ className, ...props }: Omit<React.ComponentProps<typeof Base.Tabs<A>>, "className"> & { className?: string }) {
  return <Base.Tabs<A> className={cn("flex flex-col data-vertical:flex-row", className)} {...props} />;
}

const cadreVariants = cva("[--onglet-marge:0.5rem] bg-[linear-gradient(var(--line),var(--line))] bg-no-repeat", {
  variants: {
    alignement: {
      // Filet de 1 px en fond du cadre (il ne défile pas avec les onglets), aligné sur le texte, ou bord à bord en cadre
      texte: "-mx-(--onglet-marge) bg-[length:calc(100%-2*var(--onglet-marge))_1px] bg-[position:var(--onglet-marge)_100%]",
      cadre: "bg-[length:100%_1px] bg-bottom",
    },
  },
  defaultVariants: { alignement: "texte" },
});

// `className` habille le cadre (marges, fond, marge intérieure), `classeListe` la liste elle-même (rail vertical des
// volets, components/onglets-volets.tsx) ; les autres props, `ref` comprise, vont à la liste.
function TabsList({
  className,
  classeListe,
  alignement,
  ...props
}: Omit<React.ComponentProps<typeof Base.TabsList>, "className"> & VariantProps<typeof cadreVariants> & { className?: string; classeListe?: string }) {
  return (
    <ScrollArea fondu="x" className={cn(cadreVariants({ alignement }), className)}>
      <ScrollAreaViewport className="scroll-px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ScrollAreaContent>
          <Base.TabsList
            className={cn(
              "flex w-max min-w-full items-stretch gap-0.5 sm:gap-2",
              // En cadre, une marge de 12 px au bout pour que le dernier onglet ne bute pas contre le bord ; alignée sur
              // le texte, la liste a déjà la marge du dernier onglet (une marge de plus ferait déborder 4 onglets).
              alignement === "cadre" && "after:shrink-0 after:basis-3 after:content-['']",
              classeListe,
            )}
            {...props}
          />
        </ScrollAreaContent>
      </ScrollAreaViewport>
    </ScrollArea>
  );
}

function TabsTab({ className, children, ...props }: Omit<React.ComponentProps<typeof Base.TabsTab>, "className"> & { className?: string }) {
  return (
    <Base.TabsTab
      className={cn(
        "anneau-dedans relative inline-flex h-[46px] items-center justify-center gap-1.5 px-(--onglet-marge,0.5rem) text-[0.9375rem] whitespace-nowrap text-ink-3 transition-colors duration-150 ease-fil hover:text-ink focus-clavier:rounded-md active:text-ink data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Bêta UI SDK : data-selected est posé vide, la variante data-selected: de shadcn attend « true ».
        "data-[selected]:font-semibold data-[selected]:text-ink",
        // Soulignement de 2 px à la largeur du libellé (pseudo-élément : il ne s'arrondit pas avec l'anneau de focus)
        "after:pointer-events-none after:absolute after:inset-x-(--onglet-marge,0.5rem) after:bottom-0 after:h-0.5 after:transition-colors after:duration-150 data-[selected]:after:bg-cta",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        // Deux couches : la largeur en 600 (invisible) et le libellé à la graisse de l'onglet
        <span className="grid *:col-start-1 *:row-start-1">
          <span aria-hidden="true" className="invisible font-semibold">
            {children}
          </span>
          <span>{children}</span>
        </span>
      ) : (
        children
      )}
    </Base.TabsTab>
  );
}

// Icône décorative de l'onglet, hors de son nom accessible.
function TabsTabIcon({ className, ...props }: Omit<React.ComponentProps<typeof Base.TabsTabIcon>, "className"> & { className?: string }) {
  return <Base.TabsTabIcon className={cn("inline-flex shrink-0", className)} {...props} />;
}

// Le panneau ouvert sans contenu focalisable est un arrêt de tabulation (motif onglets de l'ARIA) : anneau de la règle
// de base, rentré et aux coins des onglets ; jamais outline-none.
function TabsPanel({ className, ...props }: Omit<React.ComponentProps<typeof Base.TabsPanel>, "className"> & { className?: string }) {
  return <Base.TabsPanel className={cn("anneau-dedans focus-clavier:rounded-md", className)} {...props} />;
}

export { Tabs, TabsList, TabsTab, TabsTabIcon, TabsPanel };
