"use client";

import { ListTree } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FilLecons } from "@/components/lecon/fil-lecons";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { Button } from "@/components/ui/button";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport } from "@/components/ui/scroll-area";
import { Drawer, DrawerCloseIcon, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

type Proprietes = { slugFormation: string; titreFormation: string; leconActive: string };

// Compte « 15/94 leçons » de l'en-tête, en phrase pour les lecteurs d'écran. Une seule forme de compte dans la leçon
// (2026-11-13) : « 15/94 » en mono, sans espaces, le mot en Inter. `court` : « 15/94 », sans l'unité, sur le bouton du
// programme.
function Compte({ terminees, total, court = false, className }: { terminees: number; total: number; court?: boolean; className?: string }) {
  return (
    <span className={cn("text-xs whitespace-nowrap text-ink-2", className)}>
      <span aria-hidden="true">
        <span className="donnee">
          {terminees}/{total}
        </span>
        {court ? null : `${INSECABLE}leçon${total > 1 ? "s" : ""}`}
      </span>
      <span className="sr-only">
        {terminees} leçon{terminees > 1 ? "s" : ""} terminée{terminees > 1 ? "s" : ""} sur {total}
      </span>
    </span>
  );
}

// Programme de la leçon (colonne de droite dès 1 000 px, tiroir en dessous) : la barre de progression et « 15/94 leçons », puis
// les modules repliables (seul celui de la leçon ouverte est déplié) qui défilent seuls jusqu'à elle. L'en-tête du module
// reste collé en haut pendant qu'on fait défiler ses leçons (2026-12-06) ; en bas, un fondu (ScrollArea) pour qu'une
// ligne coupée par le bord ne paraisse pas tranchée (NOUVEAU-E-3). Lit le programme et
// ses bascules dans SuiviLecons : compte, barre et nœuds changent ensemble quand l'élève termine la leçon. Sans le nom de
// la formation (2026-11-13) : la barre fine de la leçon le porte déjà, et l'en-tête du tiroir aussi ; sans le pied
// « Prochain jalon » ou « Reste à suivre », que le programme et la page de la formation disent déjà.
// `enColonne` : dans la colonne fixe de la page, l'en-tête a la hauteur de la barre de la leçon (58 px), leurs filets
// se suivent ; la bulle d'aide est posée sur le bas de cette colonne, la liste finit au-dessus d'elle (--bulle-aide).
export function ProgrammeLecon({
  slugFormation,
  leconActive,
  dansTiroir = false,
  enColonne = false,
  className,
}: Proprietes & { dansTiroir?: boolean; enColonne?: boolean; className?: string }) {
  const suivi = useSuiviLecons();
  if (!suivi) return null;
  const { terminees, total, modulesServeur } = suivi;

  return (
    // `--fond-programme` : le fond sur lequel les en-têtes de module restent collés (tiroir ou colonne de la page)
    <div className={cn("flex min-h-0 flex-col", dansTiroir ? "[--fond-programme:var(--surface-2)]" : "[--fond-programme:var(--background)]", className)}>
      <div
        className={cn(
          "grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 border-b border-canvas-line px-[18px]",
          dansTiroir ? "pt-1 pb-4" : enColonne ? "h-[59px]" : "py-4",
        )}
      >
        <Progress value={total ? (terminees / total) * 100 : 0} ton="canevas" taille="fine" aria-label="Progression dans la formation">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
        <Compte terminees={terminees} total={total} />
      </div>
      <ScrollArea fondu="bas" className="flex-1">
        <ScrollAreaViewport className="overscroll-contain">
          <ScrollAreaContent className={dansTiroir ? "pb-[env(safe-area-inset-bottom)]" : "pb-(--bulle-aide,0px)"}>
            <FilLecons slugFormation={slugFormation} modules={modulesServeur} leconActive={leconActive} surScene />
          </ScrollAreaContent>
        </ScrollAreaViewport>
      </ScrollArea>
    </div>
  );
}

// Sous 1 000 px de large, le programme quitte la bande : un petit bouton de la barre fine (« Programme » et le compte,
// le compte seul au téléphone) l'ouvre en tiroir (sombre, depuis la droite). L'en-tête du tiroir nomme la formation (lien
// vers sa page), sans titre « Programme » en plus : le bouton qui l'ouvre le dit déjà. Une leçon choisie le referme,
// comme Échap et le voile.
export function TiroirProgramme(proprietes: Proprietes) {
  const suivi = useSuiviLecons();
  const [ouvert, setOuvert] = useState(false);
  if (!suivi) return null;

  return (
    <Drawer side="right" open={ouvert} onOpenChange={(open) => setOuvert(open)}>
      {/* Icône et compte seulement, comme les autres boutons de la scène (2026-12-10) ; « Programme » en infobulle */}
      <DrawerTrigger render={<Button variant="scene" size="sm" className="gap-2" title="Programme" />}>
        <ListTree strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">Programme</span>
        <Compte terminees={suivi.terminees} total={suivi.total} court />
      </DrawerTrigger>
      <DrawerContent
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("a[href]")) setOuvert(false);
        }}
        className="gap-0 bg-surface-2 p-0 text-ink data-[side=right]:w-[min(400px,calc(100%-40px))]"
      >
        <div className="flex min-h-[52px] shrink-0 items-center py-3 pr-14 pl-[18px]">
          <DrawerTitle className="titre-carte leading-tight font-semibold text-on-canvas">
            <Link href={`/formations/${proprietes.slugFormation}`} className="transition-colors hover:text-on-canvas-2">
              <span className="sr-only">Programme de la formation </span>
              {typographie(proprietes.titreFormation)}
            </Link>
          </DrawerTitle>
        </div>
        <ProgrammeLecon {...proprietes} dansTiroir className="min-h-0 flex-1" />
        <DrawerCloseIcon className="top-2.5" />
      </DrawerContent>
    </Drawer>
  );
}
