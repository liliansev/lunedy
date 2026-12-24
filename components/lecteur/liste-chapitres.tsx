"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";
import { lecteurDeLaPage } from "@/components/lecon/lecteur-de-la-page";
import { moment } from "@/lib/temps";
import { indexChapitre } from "@/lib/lecon-bornes";
import type { Chapitre } from "@/lib/validations/chapitres";
import { INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Durée d'un chapitre, écrite comme une durée (« 12 s », « 4 min 05 ») et non comme un instant (« 0:12 ») : à côté du
// début du chapitre, « 0:12 » se lisait comme l'heure de fin.
function dureeChapitre(secondes: number) {
  const s = Math.round(secondes);
  if (s < 60) return `${s}${INSECABLE}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const reste = s % 60;
  const minutes = reste ? `${m}${INSECABLE}min${INSECABLE}${String(reste).padStart(2, "0")}` : `${m}${INSECABLE}min`;
  return h ? `${h}${INSECABLE}h${INSECABLE}${minutes}` : minutes;
}

// Onglet Chapitres sous le lecteur : une ligne de 12 px de coins par chapitre, début en mono sur 60 px, titre, durée à
// droite (celle du dernier chapitre seulement si `duree`, la durée de la vidéo, est connue) ; le chapitre en cours
// (celui qui contient l'instant lu) sur carte blanche cerclée d'un filet, en encre 600, début en encre (jaune en
// sombre). Un clic place la vidéo au début du chapitre sans la lancer. Se branche sur la vidéo de la page
// (data-lecteur) : ne se redessine que quand le chapitre en cours change, pas à chaque image. 44 px au doigt.
export function ListeChapitres({ chapitres, duree = null }: { chapitres: Chapitre[]; duree?: number | null }) {
  const racine = useRef<HTMLOListElement>(null);
  const trouverVideo = useCallback(() => lecteurDeLaPage(racine.current), []);
  const abonner = useCallback(
    (f: () => void) => {
      const v = trouverVideo();
      if (!v) return () => undefined;
      for (const e of ["timeupdate", "seeked", "loadedmetadata"] as const) v.addEventListener(e, f);
      return () => {
        for (const e of ["timeupdate", "seeked", "loadedmetadata"] as const) v.removeEventListener(e, f);
      };
    },
    [trouverVideo],
  );
  const courant = useSyncExternalStore(
    abonner,
    () => indexChapitre(chapitres, trouverVideo()?.currentTime ?? 0),
    () => -1,
  );

  return (
    <ol ref={racine} aria-label="Chapitres de la vidéo" className="grid gap-0.5">
      {chapitres.map((c, i) => {
        const fin = chapitres[i + 1]?.debut ?? duree;
        return (
          <li key={c.debut}>
            <button
              type="button"
              aria-current={i === courant ? "true" : undefined}
              aria-label={`${c.titre}, à ${moment(c.debut)}`}
              onClick={() => {
                const v = trouverVideo();
                if (v) v.currentTime = c.debut;
              }}
              className={cn(
                "anneau-dedans grid w-full grid-cols-[60px_minmax(0,1fr)_auto] gap-3 rounded-controle px-3.5 py-3 text-left text-[0.96875rem] leading-snug text-ink-2 transition-colors hover:bg-hover hover:text-ink active:bg-hover pointer-coarse:min-h-11",
                "aria-[current=true]:bg-surface aria-[current=true]:font-semibold aria-[current=true]:text-ink aria-[current=true]:ring-1 aria-[current=true]:ring-line aria-[current=true]:hover:bg-surface",
              )}
            >
              <span className={cn("donnee pt-px", i === courant ? "text-accent-text" : "text-ink-3")}>{moment(c.debut)}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{typographie(c.titre)}</span>
              {fin !== null && fin > c.debut ? (
                <span className="donnee pt-px font-normal whitespace-nowrap text-ink-3">
                  <span className="sr-only">durée </span>
                  {dureeChapitre(fin - c.debut)}
                </span>
              ) : (
                <span />
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
