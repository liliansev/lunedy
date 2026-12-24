// Contenus rognés : cherche, sur chaque page, un texte ou un contrôle qui sort du cadre qui le porte (carte, champ,
// panneau à bordure, à fond ou à ombre) ou qui y est coupé sans points de suspension, à lancer sur l'app compilée. node
// scripts/qa/contenus-rognes.mjs <routes.json> [largeur] [light|dark] [noms séparés par des virgules] BASE
// (http://localhost:3000) et SESSIONS (dossier des sessions Playwright, un fichier <etat>.json par état) se règlent par
// l'environnement. routes.json : [{ "etat": "admin" | "-" | …, "nom": "a-eleves", "url": "/admin", "attente"?: ms }] La
// largeur de la page ne suffit pas : un cadre `overflow-hidden` coupe son contenu sans élargir la page, et un enfant
// qui dépasse d'une carte se lit comme un défaut même quand la page ne défile pas. Ne sont pas comptés : une zone qui
// défile (voulue), une troncature à points de suspension (voulue), les éléments posés en absolu, le texte réservé aux
// lecteurs d'écran. Par page, sont rendus : « rogné » (le cadre coupe), « dépasse » (le contenu sort d'un cadre
// visible). Le plus souvent, la cause est une grille à colonne implicite `auto` qui prend la largeur d'un enfant
// insécable (`grid-cols-1` ou `min-w-0`).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const SESSIONS = process.env.SESSIONS || ".sessions";
const LARGEUR = Number(process.argv[3] || 393);
const THEME = process.argv[4] === "dark" ? "dark" : "light";
const TELEPHONE = LARGEUR < 700;
let ROUTES = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (process.argv[5]) ROUTES = ROUTES.filter((r) => process.argv[5].split(",").includes(r.nom));

const audit = () => {
  const TOLERANCE = 1.5;
  const opacite = (couleur) => {
    if (!couleur || couleur === "transparent") return 0;
    const m = couleur.match(/rgba?\(([^)]+)\)/);
    if (!m) return 1;
    const parts = m[1].split(/[ ,/]+/).filter(Boolean);
    return parts.length >= 4 ? parseFloat(parts[3]) : 1;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) < 0.05) return false;
    }
    return true;
  };
  const decrire = (el) => {
    const texte = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || el.getAttribute("placeholder") || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 44);
    const classes = (typeof el.className === "string" ? el.className : "").split(/\s+/).slice(0, 5).join(".");
    return `${el.tagName.toLowerCase()}${classes ? "." + classes : ""} « ${texte} »`;
  };
  // Un cadre : ce qui coupe (overflow), ou ce qui se voit (bordure, fond, ombre).
  const genreDuCadre = (cs) => {
    if (/(hidden|clip)/.test(cs.overflowX)) return "rogné";
    const bordure =
      (parseFloat(cs.borderLeftWidth) > 0 && opacite(cs.borderLeftColor) > 0.05) ||
      (parseFloat(cs.borderRightWidth) > 0 && opacite(cs.borderRightColor) > 0.05);
    if (bordure || opacite(cs.backgroundColor) > 0.03 || (cs.boxShadow && cs.boxShadow !== "none")) return "dépasse";
    return null;
  };
  const CONTROLES = ["IMG", "svg", "INPUT", "SELECT", "TEXTAREA", "BUTTON", "A", "VIDEO", "CANVAS"];
  const candidats = [...document.querySelectorAll("body *")].filter((el) => {
    if (el.closest("nextjs-portal,script,style,svg *,[data-nextjs-toast]")) return false;
    if (CONTROLES.includes(el.tagName)) return true;
    return [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim().length > 0);
  });
  const trouves = [];
  for (const el of candidats) {
    if (!visible(el)) continue;
    const propre = getComputedStyle(el);
    if (propre.position === "absolute" || propre.position === "fixed") continue;
    if (propre.clip && propre.clip !== "auto") continue; // réservé aux lecteurs d'écran
    const r = el.getBoundingClientRect();
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.position === "absolute" && e.getBoundingClientRect().width <= 2) break; // réservé aux lecteurs d'écran
      if (/(auto|scroll)/.test(cs.overflowX)) break; // défile : voulu
      if (/(hidden|clip)/.test(cs.overflowX) && (cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none")) break; // troncature voulue
      const genre = genreDuCadre(cs);
      if (genre) {
        const c = e.getBoundingClientRect();
        if (c.width < 1) break;
        const droite = r.right - c.right;
        const gauche = c.left - r.left;
        if (droite > TOLERANCE || gauche > TOLERANCE)
          trouves.push({ el, cadre: e, genre, de: Math.round(Math.max(droite, gauche)), cote: droite > TOLERANCE ? "droite" : "gauche" });
        break;
      }
      if (cs.position === "absolute" || cs.position === "fixed") break;
    }
  }
  // Ne garder que les éléments les plus profonds : leur parent dépasse pour la même raison.
  const feuilles = trouves.filter((t) => !trouves.some((u) => u !== t && t.el.contains(u.el)));
  const constats = feuilles.slice(0, 14).map((t) => `${t.genre} à ${t.cote} de ${t.de} px : ${decrire(t.el)} dans ${decrire(t.cadre).slice(0, 70)}`);
  const large = document.documentElement.scrollWidth;
  if (large > innerWidth + 1) constats.unshift(`la page fait ${large} px de large pour ${innerWidth}`);
  return constats;
};

const navigateur = await chromium.launch();
const file = [...ROUTES];
const resultats = {};
async function ouvrier() {
  for (let r = file.shift(); r; r = file.shift()) {
    const etat = path.join(SESSIONS, `${r.etat}.json`);
    const ctx = await navigateur.newContext({
      viewport: { width: LARGEUR, height: TELEPHONE ? 852 : 900 },
      colorScheme: THEME,
      isMobile: TELEPHONE,
      hasTouch: TELEPHONE,
      storageState: fs.existsSync(etat) ? etat : undefined,
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
      reducedMotion: "reduce",
    });
    await ctx.addInitScript((theme) => {
      try {
        localStorage.setItem("theme", theme);
      } catch {}
    }, THEME);
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + r.url, { waitUntil: "load", timeout: 45000 });
      await page.waitForFunction(() => document.fonts.status === "loaded", null, { timeout: 8000 }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector("[data-slot=skeleton],[aria-busy=true]"), null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(r.attente ?? 500);
      const constats = await page.evaluate(audit);
      if (constats.length) resultats[r.nom] = constats;
    } catch (erreur) {
      resultats[r.nom] = [`erreur : ${String(erreur).slice(0, 160)}`];
    }
    await ctx.close();
  }
}
await Promise.all(Array.from({ length: 3 }, ouvrier));
await navigateur.close();
for (const [nom, constats] of Object.entries(resultats)) console.log(`\n# ${nom}\n  ${constats.join("\n  ")}`);
console.log(`\n${Object.keys(resultats).length} page(s) à revoir sur ${ROUTES.length} (${LARGEUR} px, ${THEME === "dark" ? "sombre" : "clair"})`);
