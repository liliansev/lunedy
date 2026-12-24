"use client";

import { Menu } from "lucide-react";
import { type ReactNode, useState } from "react";
import { classesBarre } from "@/components/fond-barre";
import type { VarianteBarre } from "@/components/liens-navigation";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerCloseIcon, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

// Déclencheur personnalisé : ses classes et son contenu (icône, libellé visible qui nomme le bouton). Ex. : l'onglet
// « Menu » de la barre d'onglets de l'élève (components/eleve/barre-onglets-client.tsx).
export type DeclencheurTiroir = { className: string; children: ReactNode };

// Sous 880 px, le bouton du menu ouvre la barre latérale en tiroir depuis la gauche, au même fond (blanche pour l'élève,
// noire pour l'administration). Un lien suivi le referme, comme Échap, le voile et le glissé vers la gauche.
// `declencheur` remplace le bouton icône de la barre haute (celui que garde l'administration).
export function TiroirNavigation({ variante, declencheur, children }: { variante: VarianteBarre; declencheur?: DeclencheurTiroir; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <Drawer side="left" open={ouvert} onOpenChange={setOuvert}>
      {declencheur ? (
        <DrawerTrigger className={declencheur.className}>{declencheur.children}</DrawerTrigger>
      ) : (
        <DrawerTrigger render={<Button variant="ghost" size="icon" className="size-11 text-ink" aria-label="Ouvrir le menu" />}>
          <Menu className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
        </DrawerTrigger>
      )}
      <DrawerContent
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("a[href]")) setOuvert(false);
        }}
        className={cn("gap-0 p-0 [&_[data-entete-barre]]:pr-14 data-[side=left]:w-[280px] data-[side=left]:max-w-[calc(100%-48px)]", classesBarre(variante))}
      >
        <DrawerTitle className="sr-only">Menu</DrawerTitle>
        {children}
        <DrawerCloseIcon className="top-5" />
      </DrawerContent>
    </Drawer>
  );
}
