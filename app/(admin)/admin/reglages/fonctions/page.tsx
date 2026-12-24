import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { InterrupteursFonctions } from "@/components/admin/reglages/fonctions";
import { Bulle, Calendrier, Outil, Sceau } from "@/components/icones";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type CleFonction, FONCTIONS } from "@/lib/fonctions-base";
import { lireFonctions } from "@/lib/fonctions";
import { organismeCourant } from "@/lib/organisme/contexte";
import { horsOffre } from "@/lib/organisme/offre-hebergee";
import { exigerAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fonctions" };

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// L'icône de chaque fonction : celle de son entrée dans la barre latérale, quand elle en a une (app/(admin)/admin/layout.tsx)
const ICONES: Record<CleFonction, ReactNode> = { lives: <Calendrier />, qualiopi: <Sceau />, chat: <Bulle />, bacASable: <Outil /> };

// Fonctions de la plateforme : un onglet des Réglages, un interrupteur par fonction (lib/fonctions-base.ts). Couper une
// fonction la cache de l'admin et de l'espace élève sans rien effacer. Même colonne étroite que l'onglet Équipe.
export default function PageFonctions() {
  return (
    <main className="mx-auto w-full max-w-page-fiche px-4 py-contenu sm:px-5">
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Suspense fallback={<Squelette />}>
          <Fonctions />
        </Suspense>
      </div>
    </main>
  );
}

async function Fonctions() {
  await exigerAdmin();
  const fonctions = await lireFonctions();
  return (
    <>
      <EntetePage dansOnglet titre="Fonctions" description="Couper cache la fonction sans rien effacer" />
      <div className={CADRE}>
        <InterrupteursFonctions initiales={fonctions} icones={ICONES} horsOffre={horsOffre(organismeCourant())} />
      </div>
    </>
  );
}

function Squelette() {
  return (
    <>
      <div className="grid gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des fonctions…
        </p>
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className={CADRE} aria-hidden="true">
        {FONCTIONS.map((f) => (
          <div key={f.cle} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 border-b border-line px-4 py-3.5 last:border-b-0">
            <Skeleton className="row-span-2 size-5" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="row-span-2 h-[22px] w-[38px] rounded-full" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
        ))}
      </div>
    </>
  );
}
