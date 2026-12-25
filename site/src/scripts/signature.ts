import { SIGNATURE_VOUS } from "@/donnees/signature-vous";

// Le cadre de signature du haut de page. Le tracé reste en mémoire, dans l'onglet : ni stockage, ni envoi.
// Il est rendu par le dernier appel de la page (écouter « signature »).

export type Trace = { l: number; h: number; traits: string[] } | null;

let trace: Trace = null;
export const lireTrace = () => trace;

const SVG = "http://www.w3.org/2000/svg";
const LONGUEUR_MIN = 70;
const REPOS_MS = 650;
const REPOS_DOIGT_MS = 1200;
const VEILLE_MS = 3000;
const ELAN_MS = 250;
const DEBORD = 24;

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
    // La feuille est posée un peu de travers : le point se lit dans le repère du dessin, pas dans celui de l'écran
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(dessin.getScreenCTM()!.inverse());
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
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

  // Au doigt, glisser vers le haut ou le bas doit faire défiler la page : le cadre ne la retient (data-arme) qu'après un
  // premier contact voulu, et la relâche dès que la signature est posée, que la page bouge, qu'on touche ailleurs ou au
  // bout de quelques secondes.
  let veille = 0;
  const armer = (arme: boolean) => {
    clearTimeout(veille);
    cadre.toggleAttribute("data-arme", arme);
    if (arme) veille = window.setTimeout(() => armer(false), VEILLE_MS);
  };
  document.addEventListener("pointerdown", (e) => {
    if (!cadre.contains(e.target as Node)) armer(false);
  });
  let defilement = -ELAN_MS;
  document.addEventListener(
    "scroll",
    () => {
      defilement = performance.now();
      if (cadre.hasAttribute("data-arme")) armer(false);
    },
    { passive: true },
  );

  let enCours = false;
  let muet = false;
  let elan = false;
  let vertical = false;
  let sorti: number | null = null;
  let longueur = 0;

  cadre.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    enCours = true;
    // Une signature déjà posée ne change pas quand le doigt ne fait que passer
    muet = trace !== null && e.pointerType !== "mouse";
    // Un doigt qui arrête la page dans son élan ne vient pas signer
    elan = performance.now() - defilement < ELAN_MS;
    sorti = null;
    clearTimeout(veille);
    clearTimeout(minuteur);
    cadre.setPointerCapture(e.pointerId);
    longueur = 0;
    points = [position(e)];
  });

  cadre.addEventListener("pointermove", (e) => {
    if (!enCours) return;
    if (sorti !== null) {
      window.scrollBy({ top: sorti - e.clientY, behavior: "instant" });
      sorti = e.clientY;
      return;
    }
    if (muet) return;
    // Le trait quitte le cadre par le haut ou par le bas : c'était un défilement, la page prend le relais
    const r = cadre.getBoundingClientRect();
    if (e.pointerType !== "mouse" && (e.clientY < r.top - DEBORD || e.clientY > r.bottom + DEBORD)) {
      chemin?.remove();
      chemin = null;
      sorti = e.clientY;
      return;
    }
    for (const brut of e.getCoalescedEvents?.() ?? [e]) {
      const p = position(brut);
      const [x, y] = points.at(-1)!;
      const pas = Math.hypot(p[0] - x, p[1] - y);
      if (pas < 1.5) continue;
      longueur += pas;
      points.push(p);
    }
    if (points.length < 2) return;
    if (!chemin) {
      // Une signature posée sans tracer laisse la place au vrai trait
      if (dessin.querySelector("[pathLength]")) {
        vider();
        publier(null);
      }
      dessin.removeAttribute("viewBox");
      chemin = document.createElementNS(SVG, "path");
      dessin.append(chemin);
    }
    chemin.setAttribute("d", enCourbe(points));
  });

  const lever = (e: PointerEvent) => {
    if (!enCours) return;
    enCours = false;
    const defile = e.type === "pointercancel" || sorti !== null;
    if (chemin && defile) chemin.remove();
    else if (chemin) {
      const [x, y] = points[0]!;
      const [x2, y2] = points.at(-1)!;
      vertical = Math.abs(y2 - y) > 4 * Math.abs(x2 - x);
      traits.push(enCourbe(points));
      parcouru += longueur;
    }
    chemin = null;
    armer(e.pointerType !== "mouse" && !defile && !muet && !elan);
    if (muet || parcouru < LONGUEUR_MIN) return;
    // On attend que la main se repose : une signature a souvent plusieurs traits
    minuteur = window.setTimeout(
      () => {
        armer(false);
        // Un seul trait, presque vertical, au doigt : la personne voulait faire défiler la page
        if (e.pointerType !== "mouse" && traits.length === 1 && vertical) return vider();
        publier({ l: cadre.clientWidth, h: cadre.clientHeight, traits: [...traits] });
      },
      e.pointerType === "mouse" ? REPOS_MS : REPOS_DOIGT_MS,
    );
  };
  cadre.addEventListener("pointerup", lever);
  cadre.addEventListener("pointercancel", lever);

  sansTracer.addEventListener("click", () => {
    vider();
    const { l, h, traits: modele } = SIGNATURE_VOUS;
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
