import { SIGNATURES } from "@/donnees/signatures";

// Le cadre de signature du haut de page. Le tracé reste en mémoire, dans l'onglet : ni stockage, ni envoi.
// Il est rendu par le dernier appel de la page (écouter « signature »).

export type Trace = { l: number; h: number; traits: string[] } | null;

let trace: Trace = null;
export const lireTrace = () => trace;

const SVG = "http://www.w3.org/2000/svg";
const LONGUEUR_MIN = 70;
const REPOS_MS = 650;

type Reglages = {
  cadre: HTMLElement;
  dessin: SVGSVGElement;
  sansTracer: HTMLButtonElement;
  effacer: HTMLButtonElement;
  auChangement: (signe: boolean) => void;
};

export function brancherSignature({ cadre, dessin, sansTracer, effacer, auChangement }: Reglages) {
  let traits: string[] = [];
  let points: [number, number][] = [];
  let chemin: SVGPathElement | null = null;
  let parcouru = 0;
  let minuteur = 0;

  const publier = (nouveau: Trace) => {
    trace = nouveau;
    sansTracer.hidden = nouveau !== null;
    effacer.hidden = nouveau === null;
    auChangement(nouveau !== null);
    document.dispatchEvent(new CustomEvent("signature"));
  };

  const vider = () => {
    clearTimeout(minuteur);
    traits = [];
    parcouru = 0;
    dessin.replaceChildren();
  };

  const position = (e: PointerEvent): [number, number] => {
    const r = dessin.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10];
  };

  // Courbes passant par le milieu de deux points : le trait reste souple, même tracé vite
  const enCourbe = (p: [number, number][]) => {
    const [premier] = p;
    if (!premier) return "";
    if (p.length < 3) return `M${premier.join(" ")}L${p.at(-1)!.join(" ")}`;
    let d = `M${premier.join(" ")}`;
    for (let i = 1; i < p.length - 1; i++) {
      const [x, y] = p[i]!;
      const [x2, y2] = p[i + 1]!;
      d += `Q${x} ${y} ${(x + x2) / 2} ${(y + y2) / 2}`;
    }
    return d;
  };

  cadre.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    // Une signature posée sans tracer laisse la place au vrai trait
    if (dessin.querySelector("[pathLength]")) {
      vider();
      publier(null);
    }
    clearTimeout(minuteur);
    cadre.setPointerCapture(e.pointerId);
    dessin.removeAttribute("viewBox");
    points = [position(e)];
    chemin = document.createElementNS(SVG, "path");
    dessin.append(chemin);
  });

  cadre.addEventListener("pointermove", (e) => {
    if (!chemin) return;
    for (const brut of e.getCoalescedEvents?.() ?? [e]) {
      const p = position(brut);
      const [x, y] = points.at(-1)!;
      const pas = Math.hypot(p[0] - x, p[1] - y);
      if (pas < 1.5) continue;
      parcouru += pas;
      points.push(p);
    }
    chemin.setAttribute("d", enCourbe(points));
  });

  const lever = () => {
    if (!chemin) return;
    if (points.length > 1) traits.push(enCourbe(points));
    else chemin.remove();
    chemin = null;
    if (parcouru < LONGUEUR_MIN) return;
    // On attend que la main se repose : une signature a souvent plusieurs traits
    minuteur = window.setTimeout(() => publier({ l: cadre.clientWidth, h: cadre.clientHeight, traits: [...traits] }), REPOS_MS);
  };
  cadre.addEventListener("pointerup", lever);
  cadre.addEventListener("pointercancel", lever);

  sansTracer.addEventListener("click", () => {
    vider();
    const { l, h, traits: modele } = SIGNATURES.vous;
    dessin.setAttribute("viewBox", `-40 -14 ${l + 80} ${h + 28}`);
    modele.forEach((d, i) => {
      const p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      p.setAttribute("pathLength", "1");
      p.style.setProperty("--rang", String(i));
      dessin.append(p);
    });
    publier({ l, h, traits: [...modele] });
    effacer.focus();
  });

  effacer.addEventListener("click", () => {
    vider();
    publier(null);
    sansTracer.focus();
  });
}
