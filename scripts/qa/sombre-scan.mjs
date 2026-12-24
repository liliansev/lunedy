// Relevé de ce qui se distingue mal, à lancer sur l'app compilée. node scripts/qa/sombre-scan.mjs <routes.json>
// <dossier de sortie> <variante> [noms séparés par des virgules] variante : sombre-1440, sombre-393, clair-1440 ou
// clair-393 ; BASE (http://localhost:3000) et SESSIONS (dossier des sessions Playwright, un fichier <etat>.json par
// état) se règlent par l'environnement. routes.json : [{ "etat": "admin" | "-" | …, "nom": "a-eleves", "url": "/admin",
// "actions"?: [{ "clic": { "role", "name" } } | { "touche" } | { "taper" } | { "attendre" }], "bureau"?: true, "tel"?:
// true, "attente"?: ms, "page"?: false }] Par page : contrôles (bord ou fond contre l'extérieur), surfaces, pastilles
// et traits (fond contre l'extérieur, filet), filets seuls, textes, icônes, textes indicatifs. Le tout est regroupé par
// paire de couleurs dans scan-<variante>.json, avec une capture par page. Repères : champ ou état sous 3:1, surface ou
// filet sous 1,2, texte sous 4,5:1.
import fs from "node:fs";
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:3000";
const SESSIONS = process.env.SESSIONS || ".sessions";
const ROUTES = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const SORTIE = process.argv[3];
const V = {
  "sombre-1440": { w: 1440, h: 900, theme: "dark" },
  "sombre-393": { w: 393, h: 852, theme: "dark", mobile: true },
  "clair-1440": { w: 1440, h: 900, theme: "light" },
  "clair-393": { w: 393, h: 852, theme: "light", mobile: true },
}[process.argv[4]];
const NOM = process.argv[4];
const SEUL = process.argv[5] ? process.argv[5].split(",") : null;
const audit = () => {
  const lum = (c) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const A = lum(a),
      B = lum(b);
    return +((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05)).toFixed(2);
  };
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  const parse = (s) => {
    if (!s || s === "transparent" || s === "rgba(0, 0, 0, 0)") return null;
    if (cache.has(s)) return cache.get(s);
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "#000";
    cx.fillStyle = s;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const c = { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    cache.set(s, c);
    return c;
  };
  const sur = (c, base) => ({ r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) });
  const fond = (el) => {
    const layers = [];
    let base = null;
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) {
        if (c.a >= 0.99) {
          base = c;
          break;
        }
        layers.push(c);
      }
    }
    if (!base) base = { r: 16, g: 16, b: 17 };
    for (const l of layers.reverse()) base = sur(l, base);
    return base;
  };
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const visible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || cs.visibility === "hidden" || cs.display === "none") return false;
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    return op > 0.05;
  };
  const desc = (el) => {
    const role = el.getAttribute("role");
    const et = ["data-checked", "aria-checked", "aria-selected", "aria-pressed", "aria-current", "data-state", "data-selected", "disabled", "aria-disabled"]
      .filter((a) => el.hasAttribute(a))
      .map((a) => a.replace("aria-", "").replace("data-", "") + (el.getAttribute(a) && el.getAttribute(a) !== "true" ? "=" + el.getAttribute(a) : ""))
      .join(",");
    return (
      el.tagName.toLowerCase() +
      (el.type && el.tagName === "INPUT" ? ":" + el.type : "") +
      (role ? "[" + role + "]" : "") +
      (et ? "{" + et + "}" : "") +
      " " +
      String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className)
        .replace(/\s+/g, " ")
        .slice(0, 110)
    );
  };
  const bord = (el, ext) => {
    const cs = getComputedStyle(el);
    let best = null;
    for (const cote of ["Top", "Bottom", "Left", "Right"]) {
      if (parseFloat(cs["border" + cote + "Width"]) > 0 && cs["border" + cote + "Style"] !== "none") {
        const c = parse(cs["border" + cote + "Color"]);
        if (c && c.a > 0.02) {
          best = sur(c, ext);
          break;
        }
      }
    }
    if (!best) {
      // Anneau posé en ombre (0 0 0 Npx, posé dedans ou dehors) : Tailwind empile plusieurs ombres, dont des vides.
      for (const m of (cs.boxShadow || "").matchAll(/(rgba?\([^)]+\))\s+0px\s+0px\s+0px\s+([\d.]+)px/g)) {
        const c = parse(m[1]);
        if (c && c.a > 0.02 && parseFloat(m[2]) > 0) {
          best = sur(c, ext);
          break;
        }
      }
    }
    if (!best && parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== "none") {
      const c = parse(cs.outlineColor);
      if (c && c.a > 0.02) best = sur(c, ext);
    }
    return best;
  };
  const res = { controles: [], surfaces: [], filets: [], textes: [], icones: [], indicatifs: [] };
  const SEL =
    "input:not([type=hidden]), textarea, select, button, [role=switch], [role=checkbox], [role=radio], [role=combobox], [role=slider], [role=tab], [role=button], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=menuitem]";
  const controles = new Set(document.querySelectorAll(SEL));
  for (const el of controles) {
    if (!visible(el) || el.closest(".sr-only")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) continue;
    const ext = fond(el.parentElement || el);
    const cs = getComputedStyle(el);
    const propre = parse(cs.backgroundColor);
    const bg = propre && propre.a > 0 ? sur(propre, ext) : ext;
    const b = bord(el, ext);
    const role = el.getAttribute("role");
    const tag = el.tagName;
    const genre =
      (tag === "INPUT" && /checkbox|radio|range/.test(el.type)) || /switch|checkbox|radio|slider|menuitemcheckbox|menuitemradio/.test(role || "")
        ? "etat"
        : tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || role === "combobox"
          ? "champ"
          : role === "tab"
            ? "onglet"
            : role === "option" || role === "menuitem"
              ? "option"
              : "bouton";
    const cFond = ratio(bg, ext);
    const cBord = b ? Math.max(ratio(b, ext), ratio(b, bg)) : 0;
    const texte = (el.innerText || el.value || "").trim().length > 0;
    res.controles.push({
      k: [genre, hex(bg), b ? hex(b) : "-", hex(ext)].join("|"),
      genre,
      cFond,
      cBord,
      meilleur: Math.max(cFond, cBord),
      texte,
      d: desc(el),
      w: Math.round(r.width),
      h: Math.round(r.height),
      off: !!el.closest('[disabled],[aria-disabled="true"]'),
    });
    if ((tag === "INPUT" || tag === "TEXTAREA") && el.placeholder && !el.value) {
      const c = parse(getComputedStyle(el, "::placeholder").color);
      if (c) {
        const fg = sur(c, bg);
        res.indicatifs.push({ k: [hex(fg), hex(bg)].join("|"), c: ratio(fg, bg), d: el.placeholder.slice(0, 40) });
      }
    }
  }
  document.querySelectorAll("body *").forEach((el) => {
    if (controles.has(el) || el.closest("svg") || ["SCRIPT", "STYLE", "NOSCRIPT", "HTML", "BODY"].includes(el.tagName)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    if (!visible(el) || el.closest(".sr-only")) return;
    const cs = getComputedStyle(el);
    const ext = fond(el.parentElement || el);
    const propre = parse(cs.backgroundColor);
    const aFond = propre && propre.a > 0.02;
    const bg = aFond ? sur(propre, ext) : ext;
    const b = bord(el, ext);
    const cFond = aFond ? ratio(bg, ext) : 1;
    if (aFond && hex(bg) !== hex(ext)) {
      const taille = r.width <= 3 || r.height <= 3 ? "trait" : r.width < 40 || r.height < 20 ? "pastille" : "surface";
      const cBord = b ? Math.max(ratio(b, ext), ratio(b, bg)) : 0;
      res.surfaces.push({
        k: [taille, hex(bg), b ? hex(b) : "-", hex(ext)].join("|"),
        taille,
        cFond,
        cBord,
        meilleur: Math.max(cFond, cBord),
        d: desc(el),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    } else if (b) {
      res.filets.push({ k: [hex(b), hex(ext)].join("|"), c: ratio(b, ext), d: desc(el), w: Math.round(r.width), h: Math.round(r.height) });
    }
  });
  const vus = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    const t = n.nodeValue.trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || vus.has(el)) continue;
    vus.add(el);
    if (el.closest(".sr-only,[hidden],script,style,noscript") || !visible(el)) continue;
    const cs = getComputedStyle(el);
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    const c = parse(cs.color);
    if (!c) continue;
    const bg = fond(el);
    const fg = sur({ ...c, a: c.a * op }, bg);
    const fsz = parseFloat(cs.fontSize);
    const gros = fsz >= 24 || (fsz >= 18.66 && parseInt(cs.fontWeight) >= 700);
    res.textes.push({
      k: [hex(fg), hex(bg)].join("|"),
      c: ratio(fg, bg),
      gros,
      fs: fsz,
      d: t.slice(0, 40),
      off: !!el.closest('[disabled],[aria-disabled="true"]'),
    });
  }
  document.querySelectorAll("svg").forEach((el) => {
    if (!visible(el) || el.closest(".sr-only")) return;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.width > 64) return;
    const cs = getComputedStyle(el);
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    let c = parse(cs.color);
    const enfant = el.querySelector("path,circle,rect,line,polyline");
    if (enfant) {
      const ce = getComputedStyle(enfant);
      const s = parse(ce.stroke),
        f = parse(ce.fill);
      if (s && s.a > 0) c = s;
      else if (f && f.a > 0) c = f;
    }
    if (!c) return;
    const bg = fond(el);
    const fg = sur({ ...c, a: c.a * op }, bg);
    res.icones.push({
      k: [hex(fg), hex(bg)].join("|"),
      c: ratio(fg, bg),
      d: desc(el.closest("button,a,[role]") || el.parentElement || el).slice(0, 90),
      off: !!el.closest('[disabled],[aria-disabled="true"]'),
    });
  });
  return res;
};
(async () => {
  const b = await chromium.launch();
  const groupes = { controles: {}, surfaces: {}, filets: {}, textes: {}, icones: {}, indicatifs: {} };
  const echecs = {};
  const etats = [...new Set(ROUTES.map((r) => r.etat))];
  fs.mkdirSync(`${SORTIE}/${NOM}`, { recursive: true });
  let fait = 0;
  for (const etat of etats) {
    const ctx = await b.newContext({
      viewport: { width: V.w, height: V.h },
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
      storageState: etat === "-" ? undefined : `${SESSIONS}/${etat}.json`,
      colorScheme: V.theme,
      isMobile: !!V.mobile,
      hasTouch: !!V.mobile,
      deviceScaleFactor: 1,
    });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem("theme", t);
      } catch {}
    }, V.theme);
    const p = await ctx.newPage();
    for (const r of ROUTES.filter((r) => r.etat === etat)) {
      if (SEUL && !SEUL.includes(r.nom)) continue;
      if ((r.bureau && V.w < 880) || (r.tel && V.w >= 880)) continue;
      try {
        await p.goto(BASE + r.url, { waitUntil: "networkidle", timeout: 90000 });
        await p.waitForTimeout(r.attente || 900);
        for (const a of r.actions || []) {
          if (a.attendre) await p.waitForTimeout(a.attendre);
          else if (a.touche) await p.keyboard.press(a.touche);
          else if (a.taper) await p.keyboard.type(a.taper, { delay: 40 });
          else if (a.clic) await p.getByRole(a.clic.role, { name: a.clic.name }).locator("visible=true").first().click({ timeout: 8000 });
        }
        if (r.actions) await p.waitForLoadState("networkidle").catch(() => {});
        await p.screenshot({ path: `${SORTIE}/${NOM}/${r.nom}.png`, fullPage: r.page !== false });
        const a = await p.evaluate(audit);
        for (const fam of Object.keys(groupes))
          for (const x of a[fam]) {
            const g = (groupes[fam][x.k] ||= {
              k: x.k,
              n: 0,
              routes: {},
              ex: [],
              ...Object.fromEntries(Object.entries(x).filter(([c]) => !["k", "d", "w", "h", "texte", "fs"].includes(c))),
            });
            g.n++;
            g.routes[r.nom] = (g.routes[r.nom] || 0) + 1;
            if (g.ex.length < 6 && !g.ex.some((e) => e.d === x.d)) g.ex.push({ d: x.d, r: r.nom, w: x.w, h: x.h, fs: x.fs });
            if (x.texte === false) g.sansTexte = (g.sansTexte || 0) + 1;
          }
        fait++;
      } catch (e) {
        echecs[r.nom] = String(e).slice(0, 300);
        await p.screenshot({ path: `${SORTIE}/${NOM}/${r.nom}-ECHEC.png` }).catch(() => {});
      }
    }
    await ctx.close();
  }
  const sortie = { echecs };
  for (const fam of Object.keys(groupes))
    sortie[fam] = Object.values(groupes[fam])
      .map((g) => ({ ...g, nbRoutes: Object.keys(g.routes).length, routes: Object.keys(g.routes).slice(0, 5) }))
      .sort((a, z) => z.n - a.n);
  fs.writeFileSync(`${SORTIE}/scan-${NOM}.json`, JSON.stringify(sortie, null, 1));
  await b.close();
  console.log("FIN", NOM, fait, "routes,", Object.keys(echecs).length, "échecs");
})();
