"use client";

import { Eraser, PenLine } from "lucide-react";
import { type PointerEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Pavé de signature (émargement du stagiaire, signature du formateur) : on signe à la souris, au stylet ou au doigt dans
// un cadre de 600 × 200 ; le tracé devient un chemin SVG (« M x y L x y … », coordonnées entières dans ce cadre) que
// traceSignatureSchema (lib/validations/qualiopi.ts) accepte et que ApercuSignature (components/qualiopi/apercu-signature.tsx)
// redessine. `onChange` reçoit le chemin à chaque trait fini, ou null quand le cadre est vide (Effacer).
// Clavier ou tracé impossible : « Signer sans tracer » appose une marque standard ; la signature reste datée, liée au
// compte et scellée par son empreinte, comme un tracé.

export const LARGEUR_SIGNATURE = 600;
export const HAUTEUR_SIGNATURE = 200;
// Marge sous le plafond de traceSignatureSchema (40 000 caractères)
const LONGUEUR_MAX = 39_000;
const PAS_MIN = 2;

type Point = [number, number];

function versChemin(traits: Point[][]) {
  return traits
    .filter((t) => t.length)
    .map((t) => {
      const [premier, ...suite] = t;
      // Un simple point : un trait de longueur nulle, que le bout arrondi du trait dessine
      const points = suite.length ? suite : [premier];
      return `M${premier[0]} ${premier[1]} ${points.map(([x, y]) => `L${x} ${y}`).join(" ")}`;
    })
    .join(" ");
}

// Marque de la signature simple : une boucle puis une onde, toujours la même
function traitSimple(): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = 90 + i * 7;
    points.push([x, Math.round(110 - 38 * Math.sin(i / 4.5) * Math.exp(-i / 70))]);
  }
  return points;
}

export function PaveSignature({
  onChange,
  disabled = false,
  libelle = "Votre signature",
  className,
}: {
  onChange: (trace: string | null) => void;
  disabled?: boolean;
  libelle?: string;
  className?: string;
}) {
  const idInstructions = useId();
  const toile = useRef<HTMLCanvasElement>(null);
  const traits = useRef<Point[][]>([]);
  const enCours = useRef<number | null>(null);
  const [vide, setVide] = useState(true);

  // Redessine tout le tracé à la taille affichée (densité de l'écran comprise)
  const dessiner = useCallback(() => {
    const c = toile.current;
    if (!c) return;
    const largeur = c.clientWidth;
    const echelle = largeur / LARGEUR_SIGNATURE;
    const densite = window.devicePixelRatio || 1;
    c.width = Math.round(largeur * densite);
    c.height = Math.round(c.clientHeight * densite);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(densite * echelle, 0, 0, densite * echelle, 0, 0);
    ctx.clearRect(0, 0, LARGEUR_SIGNATURE, HAUTEUR_SIGNATURE);
    ctx.strokeStyle = getComputedStyle(c).color;
    ctx.lineWidth = 2.75;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const t of traits.current) {
      if (!t.length) continue;
      ctx.beginPath();
      ctx.moveTo(t[0][0], t[0][1]);
      for (const [x, y] of t.length > 1 ? t.slice(1) : t) ctx.lineTo(x, y);
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    dessiner();
    const suivi = new ResizeObserver(() => dessiner());
    suivi.observe(c);
    // Le thème change la couleur de l'encre
    const theme = new MutationObserver(() => dessiner());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      suivi.disconnect();
      theme.disconnect();
    };
  }, [dessiner]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * LARGEUR_SIGNATURE;
    const y = ((e.clientY - r.top) / r.height) * HAUTEUR_SIGNATURE;
    return [Math.round(Math.min(LARGEUR_SIGNATURE, Math.max(0, x))), Math.round(Math.min(HAUTEUR_SIGNATURE, Math.max(0, y)))];
  };

  const signaler = () => {
    const chemin = versChemin(traits.current);
    setVide(!chemin);
    onChange(chemin || null);
  };

  function commencer(e: PointerEvent<HTMLCanvasElement>) {
    if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (versChemin(traits.current).length > LONGUEUR_MAX) return;
    e.preventDefault();
    // Le trait suit le doigt même hors du cadre
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointeur déjà relâché : pas de capture, le tracé continue dans le cadre
    }
    enCours.current = e.pointerId;
    traits.current.push([point(e)]);
    setVide(false);
    dessiner();
  }

  function continuer(e: PointerEvent<HTMLCanvasElement>) {
    if (enCours.current !== e.pointerId) return;
    const trait = traits.current.at(-1);
    if (!trait) return;
    const [x, y] = point(e);
    const [px, py] = trait.at(-1)!;
    if (Math.hypot(x - px, y - py) < PAS_MIN) return;
    // Plafond atteint : le trait s'arrête là
    if (versChemin(traits.current).length > LONGUEUR_MAX) return;
    trait.push([x, y]);
    dessiner();
  }

  function finir(e: PointerEvent<HTMLCanvasElement>) {
    if (enCours.current !== e.pointerId) return;
    enCours.current = null;
    signaler();
  }

  function effacer() {
    traits.current = [];
    dessiner();
    signaler();
  }

  function signatureSimple() {
    traits.current = [traitSimple()];
    dessiner();
    signaler();
  }

  return (
    <div className={cn("grid gap-2", className)}>
      <p id={idInstructions} className="texte-meta text-pretty text-ink-3">
        Signez dans le cadre<span className="pointer-coarse:hidden">, à la souris</span>
        <span className="hidden pointer-coarse:inline">, avec le doigt</span>
      </p>
      <div
        className={cn(
          "relative w-full max-w-[600px] overflow-hidden rounded-lg border-[1.5px] border-dashed bg-surface",
          vide ? "border-control-line" : "border-line-strong",
          disabled && "opacity-50",
        )}
      >
        <canvas
          ref={toile}
          role="img"
          aria-label={`${libelle}${FINE}: ${vide ? "cadre vide" : "tracée"}`}
          aria-describedby={idInstructions}
          className={cn("block aspect-[3/1] w-full touch-none text-ink select-none", disabled ? "cursor-not-allowed" : "cursor-crosshair")}
          onPointerDown={commencer}
          onPointerMove={continuer}
          onPointerUp={finir}
          onPointerCancel={finir}
        />
        {/* Ligne de signature, sous le tracé */}
        <span className="pointer-events-none absolute inset-x-[8%] bottom-[22%] border-b border-line" aria-hidden="true" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={effacer} disabled={disabled || vide}>
          <Eraser data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Effacer
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={signatureSimple} disabled={disabled}>
          <PenLine data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Signer sans tracer
        </Button>
      </div>
    </div>
  );
}
