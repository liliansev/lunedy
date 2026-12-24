import type { ReactNode } from "react";
import { POSTER_DROITE, SCENE_COMPACTE } from "@/components/lecon/gabarit";
import { Scene } from "@/components/scene";
import { cn } from "@/lib/utils";

// Scène d'un jalon ou d'une leçon fermée dans la bande de la leçon : la même scène que le lecteur, compacte, pour
// laisser le contenu à portée. Les leçons texte, quiz, atelier et check-list n'ont plus de scène depuis le 2026-12-05
// (revue de design, B2) : leur titre ouvre la page (TitreLecon, page de la leçon). Elle porte le titre de la page (h1, une seule fois : rien ne le répète dessous) et, sous lui, une ligne de
// méta facultative (`meta`, ce que le titre ne dit pas : la durée). Plus de pastille au-dessus du titre (2026-11-13) : le
// type est dans le titre (« Quiz : … ») et dans le programme, l'état du jalon dans son contenu. `repere` à droite (nœud
// du jalon, cadenas), décoratif. Un titre long n'est jamais coupé : il passe en titres denses dès 48 caractères, et la
// scène grandit s'il le faut.
export function SceneLecon({ titre, meta, repere, className }: { titre: string; meta?: ReactNode; repere?: ReactNode; className?: string }) {
  return (
    <Scene
      trame={18}
      coins="panneau"
      className={cn(
        SCENE_COMPACTE,
        "grid w-full content-end gap-2 px-[clamp(18px,3.5%,34px)] py-[clamp(18px,2vw,24px)]",
        repere && "pr-[clamp(96px,18%,180px)]",
        className,
      )}
    >
      <h1
        lang="fr"
        className={cn(
          "titre-page text-balance text-on-canvas hyphens-auto [overflow-wrap:anywhere]",
          // Un titre long (leçons importées) passe en titres denses pour tenir dans la scène sans être coupé.
          titre.length > 48 && "titres-denses",
        )}
      >
        {titre}
      </h1>
      {meta ? <p className="texte-meta text-on-canvas-2">{meta}</p> : null}
      {repere ? (
        <span className={cn("absolute top-1/2 -translate-y-1/2", POSTER_DROITE)} aria-hidden="true">
          {repere}
        </span>
      ) : null}
    </Scene>
  );
}

// Pastille de scène : 12 px 500 sur blanc à 10 %, pastille de 28 px, posée sur l'image du lecteur (reprise, vidéo en
// préparation). Les mots en Inter, ce qui se compte en mono (The Counted Is Mono Rule) : l'appelant pose `font-mono`
// sur la partie chiffrée (« Reprise à <0:15> »).
export function PastilleScene({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "legende inline-flex h-7 items-center gap-2 rounded-full bg-on-canvas/10 px-[11px] whitespace-nowrap text-on-canvas tabular-nums [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
    >
      {children}
    </span>
  );
}
