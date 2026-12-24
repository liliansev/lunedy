import type { ReactNode } from "react";
import { Mesure } from "@/components/eleve/mesure";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// En-tête de la page d'une formation (revue du 2026-12-04, B3) : pas de carte ni de scène. Le titre est un titre de
// page, à la taille de « Accueil » (24 à 30 px), posé sur le fond de la page ; dessous le sous-titre (deux lignes au
// plus), la mesure, la barre d'avancée (« 5/7 leçons · reste 3 min », `reste`), l'état de l'accès (`etats`), puis
// l'action (`aside`), sous la barre : l'œil descend du titre au bouton sans traverser la page. Pas de surtitre au-dessus
// du titre (The No Eyebrow Rule, 2026-11-13) : une date ou un compte utile passe dans `meta`. `eteinte` : accès terminé,
// le titre passe au texte secondaire et la barre se désature. La vitrine d'une offre a son propre en-tête, sur la scène
// (components/eleve/boutique/entete-offre.tsx).
export function EnteteFormation({
  titre,
  sousTitre,
  meta,
  progression,
  etats,
  aside,
  eteinte = false,
  reste = null,
}: {
  titre: string;
  sousTitre?: string | null;
  meta?: string | null;
  progression?: { terminees: number; total: number } | null;
  etats?: ReactNode;
  aside?: ReactNode;
  eteinte?: boolean;
  reste?: string | null;
}) {
  const valeur = progression?.total ? Math.round((progression.terminees / progression.total) * 100) : 0;
  return (
    <header className="grid justify-items-start gap-5">
      <div className="grid min-w-0 justify-items-start gap-2">
        <h1 lang="fr" className={cn("titre-page max-w-full text-balance break-words", eteinte && "text-ink-2")}>
          {titre}
        </h1>
        {sousTitre ? <p className="line-clamp-2 max-w-texte text-pretty text-ink-2">{sousTitre}</p> : null}
        {meta ? (
          <p className="texte-meta text-ink-3">
            <Mesure texte={meta} />
          </p>
        ) : null}
      </div>
      {/* Barre vide à 0 % : du bruit ; le bouton dit par où commencer */}
      {progression?.terminees ? (
        <div className="grid w-full max-w-[420px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Progress value={valeur} aria-label={`Progression de la formation ${titre}`} className={eteinte ? "opacity-60 grayscale" : undefined}>
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          <span className="texte-meta text-ink-2">
            <Mesure texte={`${progression.terminees}/${progression.total} leçons${reste ? ` · reste${INSECABLE}${reste}` : ""}`} />
          </span>
        </div>
      ) : null}
      {etats ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{etats}</div> : null}
      {aside ? <div className="w-full">{aside}</div> : null}
    </header>
  );
}

// Panneau de l'en-tête quand il n'y a pas de leçon à reprendre (formation finie, modules à venir, accès terminé) :
// même verre que « À suivre », texte clair, une action au plus.
export function PanneauEntete({ titre, children, action }: { titre: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <section
      aria-label={titre}
      className="grid content-start justify-items-start gap-2.5 rounded-panneau border border-canvas-line bg-on-canvas/6 dark:bg-on-canvas/11 p-[18px]"
    >
      <h2 className="titre-carte leading-snug font-semibold text-balance text-on-canvas">{titre}</h2>
      {children ? <div className="texte-meta text-on-canvas-2">{children}</div> : null}
      {action ? <div className="mt-1.5 flex flex-wrap gap-2">{action}</div> : null}
    </section>
  );
}
