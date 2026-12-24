// Cibles au doigt : vérifie par un vrai test de toucher (elementFromPoint) que chaque zone élargie à 44 px est
// atteinte, à lancer sur l'app compilée. node scripts/qa/cibles-tactiles.mjs <routes.json> [noms séparés par des
// virgules] BASE (http://localhost:3000) et SESSIONS (dossier des sessions Playwright, un fichier <etat>.json par état)
// se règlent par l'environnement. routes.json : [{ "etat": "admin" | "-" | …, "nom": "a-eleves", "url": "/admin",
// "attente"?: ms }] Une zone élargie (`cible-tactile`, `after:-inset-…`, rembourrage `pointer-coarse:py-…`) peut
// exister dans la feuille et ne rien recevoir : un parent `truncate` ou défilant la rogne, la ligne suivante la
// recouvre. Mesurer la boîte ne le voit pas. Par page, sont rendus : « rognée » (le toucher tombe sur un élément
// inerte), « basse » (zone de moins de 44 px). Un toucher qui tombe sur un autre lien ou bouton n'est pas compté : deux
// zones voisines se chevauchent, c'est voulu.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const SESSIONS = process.env.SESSIONS || ".sessions";
let ROUTES = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (process.argv[3]) ROUTES = ROUTES.filter((r) => process.argv[3].split(",").includes(r.nom));

const audit = () => {
  const INTER = "a[href],button,[role=button],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=radio],summary";
  const ACTIF = "a[href],button,input,select,textarea,label,summary,[role=button],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=radio]";
  if (!matchMedia("(pointer: coarse)").matches) return ["pointeur grossier non émulé"];
  const constats = [];
  for (const el of document.querySelectorAll(INTER)) {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || cs.pointerEvents === "none" || el.disabled || el.tabIndex < 0) continue;
    if (el.getAttribute("aria-disabled") === "true") continue;
    // Contenu d'un volet replié (<details> fermé) : il garde une boîte, mais ne se voit ni ne se touche
    if (!el.getClientRects().length || !el.checkVisibility()) continue;
    // Zone élargie par un pseudo-élément : seulement quand l'élément est positionné (sinon c'est un lien étendu à sa ligne).
    let pseudo = null;
    if (cs.position !== "static")
      for (const ps of ["::before", "::after"]) {
        const p = getComputedStyle(el, ps);
        if (!p.content || p.content === "none" || p.position !== "absolute") continue;
        const z = { gauche: parseFloat(p.left), haut: parseFloat(p.top), l: parseFloat(p.width), h: parseFloat(p.height) };
        if (Object.values(z).every(Number.isFinite) && (z.gauche < -1 || z.haut < -1)) pseudo = z;
      }
    const rembourre = /pointer-coarse:py-/.test(typeof el.className === "string" ? el.className : "");
    if (!pseudo && !rembourre) continue;
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const r = el.getBoundingClientRect();
    // Sous un ancêtre mis à l'échelle (toile des automatisations à 85 %), les mesures de la feuille suivent l'échelle.
    const e = el.offsetWidth ? r.width / el.offsetWidth : 1;
    const zone = pseudo
      ? {
          x: r.x + (parseFloat(cs.borderLeftWidth) + pseudo.gauche) * e,
          y: r.y + (parseFloat(cs.borderTopWidth) + pseudo.haut) * e,
          l: pseudo.l * e,
          h: pseudo.h * e,
        }
      : { x: r.x, y: r.y, l: r.width, h: r.height };
    const cx = zone.x + zone.l / 2;
    const cy = zone.y + zone.h / 2;
    const points = [
      [cx, zone.y + 2, "haut"],
      [cx, zone.y + zone.h - 2, "bas"],
    ];
    if (r.width < 43.5) points.push([zone.x + 2, cy, "gauche"], [zone.x + zone.l - 2, cy, "droite"]);
    const rates = [];
    for (const [x, y, cote] of points) {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      const touche = document.elementFromPoint(x, y);
      if (touche && (touche === el || el.contains(touche) || touche.closest(ACTIF))) continue;
      rates.push(`${cote} sur ${touche ? touche.tagName.toLowerCase() + "." + String(touche.className).split(/\s+/).slice(0, 3).join(".") : "rien"}`);
    }
    const nom = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const taille = `${Math.round(zone.l)}x${Math.round(zone.h)}`;
    if (rates.length) constats.push(`rognée ${taille} « ${nom} » : ${rates.join(", ")}`);
    else if (zone.h < 43.5) constats.push(`basse ${taille} « ${nom} »`);
  }
  return constats;
};

const navigateur = await chromium.launch();
const file = [...ROUTES];
const resultats = {};
async function ouvrier() {
  for (let r = file.shift(); r; r = file.shift()) {
    const etat = path.join(SESSIONS, `${r.etat}.json`);
    const ctx = await navigateur.newContext({
      viewport: { width: 393, height: 852 },
      isMobile: true,
      hasTouch: true,
      storageState: fs.existsSync(etat) ? etat : undefined,
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + r.url, { waitUntil: "load", timeout: 45000 });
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
console.log(`\n${Object.keys(resultats).length} page(s) à revoir sur ${ROUTES.length}`);
