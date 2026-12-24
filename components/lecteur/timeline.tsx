"use client";

import { Tooltip, TooltipContent } from "@ui-sdk/react/tooltip";
import { Bookmark } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { moment } from "@/lib/temps";
import { typographie } from "@/lib/typographie";
import { indexChapitre } from "@/lib/lecon-bornes";
import type { Chapitre } from "@/lib/validations/chapitres";

// Un marque-page attire le pointeur à moins de 6 px (12 px au doigt) : un clic dessus ramène exactement au repère, et
// son aperçu s'affiche.
const AIMANT = 6;
const AIMANT_DOIGT = 12;
// Au doigt, l'aperçu d'un repère touché reste 3 s.
const DUREE_APERCU_DOIGT = 3000;
// Pas du clavier (en secondes), ceux du lecteur : ← → 5 s, ↑ ↓ 30 s ; Page ↑ ↓ et Maj + flèche 30 s (largeStep).
const PAS_TOUCHE: Record<string, number> = { ArrowLeft: 5, ArrowRight: 5, ArrowUp: 30, ArrowDown: 30 };

// Repère de la frise : un marque-page, avec sa note s'il en a une.
export type Repere = { secondes: number; texte: string | null };

const borner = (v: number) => Math.min(1, Math.max(0, v));

// Fin de la mémoire tampon autour de l'instant lu, en fraction de la durée.
function tampon(el: HTMLVideoElement, duree: number) {
  let fin = 0;
  for (let i = 0; i < el.buffered.length; i++) {
    if (el.buffered.start(i) <= el.currentTime + 0.5 && el.buffered.end(i) >= el.currentTime) fin = el.buffered.end(i);
  }
  return duree ? borner(fin / duree) : 0;
}

// Frise du lecteur, sur le curseur de UI SDK (ton « scene ») : rail blanc à 16 % de 5 px, mémoire tampon, lecture en
// canvas-mark (encre, blanc cassé en sombre), repères de chapitre blancs de 3 × 13 px, marque-pages en points blancs de
// 7 px cernés de noir (même blanc que les chapitres, autre forme ; les couleurs de tags restent aux tags), curseur
// blanc de 16 px à halo voilé. Survoler un marque-page (le toucher au doigt) montre son aperçu : l'instant et sa note,
// ou « Marque-page », dans une infobulle de la top layer (au-dessus du lecteur en plein écran). Clavier sur la poignée
// : ← → 5 s, ↑ ↓ et pages 30 s, Début, Fin. Glisser ou toucher montre la cible (`onGlisse`) et ne déplace la vidéo qu'à
// la fin du geste (`onValueCommit`, puis `onAller`). Pendant la lecture, la position suit la vidéo image par image.
export function Timeline({
  video,
  duree,
  secondes,
  chapitres,
  marques,
  desactivee,
  onAller,
  onGlisse,
}: {
  video: RefObject<HTMLVideoElement | null>;
  duree: number;
  secondes: number;
  chapitres: readonly Chapitre[];
  marques: readonly Repere[];
  desactivee: boolean;
  onAller: (secondes: number) => void;
  onGlisse: (secondes: number | null) => void;
}) {
  const piste = useRef<HTMLDivElement>(null);
  // Instant lu, suivi image par image pendant la lecture ; tant que la vidéo n'est pas prête, celui du lecteur (reprise).
  const [lu, setLu] = useState<number | null>(null);
  // Cible d'un geste en cours (glisser, appui, flèches), montrée sans déplacer la vidéo.
  const [cible, setCible] = useState<number | null>(null);
  const derniereCible = useRef<number | null>(null);
  const [survol, setSurvol] = useState<{ x: number; largeur: number; t: number } | null>(null);
  // Repère dont l'aperçu est ouvert (index dans `marques`), au survol ou après un appui du doigt.
  const [apercu, setApercu] = useState<{ index: number; doigt: boolean } | null>(null);
  const points = useRef<(HTMLSpanElement | null)[]>([]);
  // Repère touché au doigt au début du geste ; un glisser de plus de 8 px l'oublie.
  const appui = useRef<{ index: number | null; x: number } | null>(null);
  const max = Math.max(duree, 1);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let image = 0;
    const suivre = () => {
      setLu(el.readyState >= 1 ? el.currentTime : null);
      piste.current?.style.setProperty("--tampon", String(tampon(el, el.duration && Number.isFinite(el.duration) ? el.duration : duree)));
    };
    const boucle = () => {
      suivre();
      image = requestAnimationFrame(boucle);
    };
    const demarrer = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(boucle);
    };
    const arreter = () => {
      cancelAnimationFrame(image);
      suivre();
    };
    const evenements = ["timeupdate", "seeked", "progress", "loadedmetadata", "durationchange", "emptied"] as const;
    for (const e of evenements) el.addEventListener(e, suivre);
    el.addEventListener("playing", demarrer);
    for (const e of ["pause", "ended", "waiting"] as const) el.addEventListener(e, arreter);
    if (!el.paused) demarrer();
    return () => {
      cancelAnimationFrame(image);
      for (const e of evenements) el.removeEventListener(e, suivre);
      el.removeEventListener("playing", demarrer);
      for (const e of ["pause", "ended", "waiting"] as const) el.removeEventListener(e, arreter);
    };
  }, [video, duree]);

  const rect = () => piste.current?.getBoundingClientRect() ?? null;
  const tempsA = (x: number) => {
    const r = rect();
    return r && r.width ? borner((x - r.left) / r.width) * duree : 0;
  };

  // Index du repère le plus proche de x, s'il est à portée de l'aimant.
  function versMarque(x: number, aimant = AIMANT) {
    const r = rect();
    if (!r || !duree) return null;
    let proche: number | null = null;
    let ecart = aimant;
    marques.forEach((m, i) => {
      const d = Math.abs(r.left + (Math.min(m.secondes, duree) / duree) * r.width - x);
      if (d <= ecart) {
        proche = i;
        ecart = d;
      }
    });
    return proche;
  }

  // Aperçu touché au doigt : il s'efface seul.
  useEffect(() => {
    if (!apercu?.doigt) return;
    const minuterie = setTimeout(() => setApercu(null), DUREE_APERCU_DOIGT);
    return () => clearTimeout(minuterie);
  }, [apercu]);

  const valeur = Math.min(max, Math.max(0, cible ?? lu ?? secondes));
  // Un repère retiré pendant son aperçu (note supprimée dans l'onglet Notes) le ferme.
  const repereApercu = apercu ? marques[apercu.index] : undefined;
  const apercuOuvert = Boolean(repereApercu && duree);
  // Ancre de l'aperçu, relue à chaque calcul de position : le point du repère ouvert.
  const indexApercu = apercu?.index ?? null;
  const ancre = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const point = indexApercu === null ? null : points.current[indexApercu];
        return point?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 };
      },
    }),
    [indexApercu],
  );
  const chapitreSurvol = survol ? chapitres[indexChapitre(chapitres, survol.t)] : undefined;

  return (
    <Slider<number>
      ton="scene"
      min={0}
      max={max}
      step={1}
      largeStep={30}
      value={valeur}
      disabled={desactivee}
      format={(s) => {
        const chapitre = chapitres[indexChapitre(chapitres, s)];
        return `${moment(s)} sur ${moment(duree)}${chapitre ? `, ${chapitre.titre}` : ""}`;
      }}
      onValueChange={(v, details) => {
        let t = v;
        if (details.reason === "step-key" && details.event instanceof KeyboardEvent && !details.event.shiftKey) {
          const pas = PAS_TOUCHE[details.event.key];
          if (pas) t = valeur + Math.sign(v - valeur) * pas;
        }
        if ((details.reason === "track-press" || details.reason === "drag") && details.event instanceof PointerEvent) {
          const doigt = details.event.pointerType !== "mouse";
          if (details.reason === "track-press") {
            const marque = versMarque(details.event.clientX, doigt ? AIMANT_DOIGT : AIMANT);
            appui.current = { index: doigt ? marque : null, x: details.event.clientX };
            if (doigt) setApercu(null);
            if (marque !== null) t = marques[marque]!.secondes;
          } else if (appui.current && Math.abs(details.event.clientX - appui.current.x) > 8) {
            appui.current.index = null;
          }
        }
        t = Math.min(duree, Math.max(0, t));
        derniereCible.current = t;
        setCible(t);
        onGlisse(t);
      }}
      onValueCommit={() => {
        const touche = appui.current?.index ?? null;
        appui.current = null;
        if (touche !== null) setApercu({ index: touche, doigt: true });
        const t = derniereCible.current;
        derniereCible.current = null;
        if (t === null) return;
        setCible(null);
        onGlisse(null);
        onAller(t);
        setLu(t);
      }}
      className="mx-2"
    >
      <SliderControl
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = rect();
          if (r) setSurvol({ x: e.clientX - r.left, largeur: r.width, t: tempsA(e.clientX) });
          const marque = cible === null ? versMarque(e.clientX) : null;
          setApercu((avant) => (marque === null ? null : avant?.index === marque && !avant.doigt ? avant : { index: marque, doigt: false }));
        }}
        onPointerLeave={() => {
          setSurvol(null);
          setApercu((avant) => (avant?.doigt ? avant : null));
        }}
      >
        <SliderTrack ref={piste}>
          <span className="absolute inset-y-0 left-0 w-[calc(var(--tampon,0)*100%)] rounded-full bg-on-canvas/14" aria-hidden="true" />
          <SliderIndicator />
          {duree
            ? chapitres
                .slice(1)
                .map((c) => (
                  <span
                    key={c.debut}
                    className="pointer-events-none absolute top-1/2 h-[13px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-canvas-mark"
                    style={{ left: `${(c.debut / duree) * 100}%` }}
                    aria-hidden="true"
                  />
                ))
            : null}
          {duree
            ? marques.map((m, i) => (
                <span
                  key={`${m.secondes}-${i}`}
                  ref={(el) => {
                    points.current[i] = el;
                  }}
                  data-repere={m.secondes}
                  className={cn(
                    "pointer-events-none absolute top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-canvas-mark ring-2 ring-canvas transition-[scale] duration-150",
                    apercu?.index === i && "scale-140",
                  )}
                  style={{ left: `${(Math.min(m.secondes, duree) / duree) * 100}%` }}
                  aria-hidden="true"
                />
              ))
            : null}
          <SliderThumb aria-label="Position dans la vidéo" />
        </SliderTrack>
        {survol && duree && !apercuOuvert ? (
          <span
            className={cn(
              "pointer-events-none absolute bottom-full mb-2 inline-flex h-7 max-w-[min(280px,100%)] items-center gap-1.5 rounded-full border border-canvas-line bg-canvas-2 px-2.5 text-xs whitespace-nowrap text-on-canvas shadow-flottant",
              survol.x < 110 ? "translate-x-0" : survol.x > survol.largeur - 110 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: survol.x }}
            aria-hidden="true"
          >
            <span className="donnee text-xs">{moment(survol.t)}</span>
            {chapitreSurvol ? <span className="min-w-0 truncate text-on-canvas-2">{chapitreSurvol.titre}</span> : null}
          </span>
        ) : null}
      </SliderControl>
      {/* Aperçu du repère : une seule infobulle contrôlée, ancrée au point survolé ou touché. Elle ne prend pas le
          pointeur : la frise reste cliquable dessous. Les lecteurs d'écran trouvent les mêmes notes dans l'onglet Notes.
          Habillée ici (carte de scène sans flèche) : celle de components/ui/tooltip est une bulle d'encre fléchée. */}
      <Tooltip
        open={apercuOuvert}
        onOpenChange={(ouvert) => {
          if (!ouvert) setApercu(null);
        }}
      >
        <TooltipContent
          anchor={ancre}
          side="top"
          sideOffset={14}
          collisionPadding={8}
          aria-hidden="true"
          className="dark pointer-events-none grid w-max max-w-[min(280px,var(--available-width))] origin-(--transform-origin) gap-0.5 rounded-xl border border-canvas-line bg-canvas-2 px-2.5 py-1.5 text-xs text-on-canvas shadow-flottant transition-[opacity,scale] duration-100 ease-fil data-[starting-style]:scale-95 data-[starting-style]:opacity-0"
        >
          {repereApercu ? (
            <>
              <span className="flex items-center gap-1.5">
                <Bookmark className="size-3 text-on-canvas-2" strokeWidth={1.75} aria-hidden="true" />
                <span className="donnee text-xs">{moment(repereApercu.secondes)}</span>
                {repereApercu.texte ? null : <span className="text-on-canvas-2">Marque-page</span>}
              </span>
              {repereApercu.texte ? <span className="line-clamp-3 [overflow-wrap:anywhere]">{typographie(repereApercu.texte)}</span> : null}
            </>
          ) : null}
        </TooltipContent>
      </Tooltip>
    </Slider>
  );
}
