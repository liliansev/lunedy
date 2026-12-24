// Boutons recouverts : cherche, sur chaque page, un bouton, un lien ou un champ visible dont le centre est caché par un
// autre élément (marge, zone de toucher agrandie, calque). Rien ne se voit à l'œil, mais le toucher part ailleurs. À
// lancer sur l'app compilée. node scripts/qa/boutons-couverts.mjs <routes.json> [largeur]. BASE, SESSIONS et le format
// de routes.json : voir contenus-rognes.mjs.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const SESSIONS = process.env.SESSIONS || ".sessions";
const LARGEUR = Number(process.argv[3] || 393);
const TELEPHONE = LARGEUR < 700;
const ROUTES = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));

const audit = async () => {
  const CIBLES = "main button, main a[href], main [role=radio], main [role=tab], main input, main select, main summary";
  const trouves = new Set();
  for (const el of document.querySelectorAll(CIBLES)) {
    const visible = el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true });
    if (el.disabled || !visible || getComputedStyle(el).pointerEvents === "none") continue;
    const avant = el.getClientRects()[0];
    if (!avant || avant.width < 6 || avant.height < 6) continue;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    await new Promise((suite) => setTimeout(suite, 60));
    const r = el.getClientRects()[0];
    if (!r) continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
    const dessus = document.elementFromPoint(x, y);
    if (!dessus || el.contains(dessus) || (dessus.contains(el) && dessus.matches("button, a, label"))) continue;
    const libelle = el.closest("label") || el.labels?.[0];
    if (libelle?.contains(dessus)) continue;
    const nom = (el.getAttribute("aria-label") || el.innerText || el.name || el.tagName).trim().replace(/\s+/g, " ").slice(0, 50);
    trouves.add(`« ${nom} » sous ${dessus.tagName.toLowerCase()}.${String(dessus.className).slice(0, 60)}`);
  }
  return [...trouves];
};

const navigateur = await chromium.launch();
const parEtat = Object.groupBy(ROUTES, (r) => r.etat);
const lots = Object.entries(parEtat).flatMap(([etat, routes]) =>
  Array.from({ length: Math.ceil(routes.length / 25) }, (_, i) => [etat, routes.slice(i * 25, i * 25 + 25)]),
);
let aRevoir = 0;
const travailler = async () => {
  for (let lot = lots.shift(); lot; lot = lots.shift()) {
    const [etat, routes] = lot;
    const contexte = await navigateur.newContext({
      viewport: { width: LARGEUR, height: TELEPHONE ? 852 : 900 },
      isMobile: TELEPHONE,
      hasTouch: TELEPHONE,
      reducedMotion: "reduce",
      storageState: etat === "-" ? undefined : path.join(SESSIONS, `${etat}.json`),
    });
    const page = await contexte.newPage();
    for (const route of routes) {
      try {
        await page.goto(BASE + route.url, { waitUntil: "load" });
        await page.waitForTimeout(route.attente ?? 1200);
        const trouves = await page.evaluate(audit);
        if (!trouves.length) continue;
        console.log(`# ${route.nom}\n  ${trouves.join("\n  ")}\n`);
      } catch (erreur) {
        console.log(`# ${route.nom}\n  échec : ${String(erreur.message).slice(0, 100)}\n`);
      }
      aRevoir++;
    }
    await contexte.close();
  }
};
await Promise.all([travailler(), travailler(), travailler()]);
await navigateur.close();
console.log(`${aRevoir} page(s) à revoir sur ${ROUTES.length} (${LARGEUR} px)`);
process.exit(aRevoir ? 1 : 0);
