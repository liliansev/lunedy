// Sert le site de présentation (site/dist), tenu en mémoire. Fermé par défaut : sans SITE_OUVERT=1 à la construction, il
// demande SITE_CODE et n'est pas indexé. Toute autre adresse reliée au conteneur (www) mène à SITE_URL.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const { SITE_OUVERT = "0", SITE_CODE = "", SITE_URL = "https://lunedy.fr", SITE_DOSSIER = "/site", PORT = "3000" } = process.env;
const OUVERT = SITE_OUVERT === "1";
const PUBLIQUE = new URL(SITE_URL);
if (!OUVERT && SITE_CODE.length < 8) {
  console.error("[site] SITE_CODE : au moins 8 caractères tant que le site est fermé.");
  process.exit(1);
}

const COOKIE = "lunedy_site";
const FENETRE = 10 * 60_000;
const ESSAIS_PAR_IP = 10;
const ESSAIS_EN_TOUT = 100;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
};
const fichiers = new Map();
for (const entree of await readdir(SITE_DOSSIER, { recursive: true, withFileTypes: true })) {
  if (!entree.isFile()) continue;
  const chemin = join(entree.parentPath, entree.name);
  const extension = extname(chemin);
  const corps = await readFile(chemin);
  const adresse = `/${relative(SITE_DOSSIER, chemin)}`;
  const texte = [".html", ".css", ".js", ".svg", ".xml"].includes(extension);
  fichiers.set(extension === ".html" ? adresse.replace(/(index)?\.html$/, "") : adresse, {
    corps,
    type: TYPES[extension] ?? "application/octet-stream",
    br: texte ? brotliCompressSync(corps) : undefined,
    gzip: texte ? gzipSync(corps) : undefined,
    duree: adresse.startsWith("/_astro/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
}

const sceau = createHmac("sha256", SITE_CODE || randomBytes(32))
  .update("entrée du site")
  .digest("hex");
const egal = (a, b) => {
  const cle = randomBytes(32);
  const h = (t) => createHmac("sha256", cle).update(String(t)).digest();
  return timingSafeEqual(h(a), h(b));
};
const entre = (requete) =>
  OUVERT ||
  String(requete.headers.cookie ?? "")
    .split(";")
    .some((c) => c.trim().startsWith(`${COOKIE}=`) && egal(c.trim().slice(COOKIE.length + 1), sceau));

// La dernière adresse est celle que pose le proxy du serveur ; les précédentes viennent du visiteur
const ipDe = (requete) =>
  String(requete.headers["x-forwarded-for"] ?? "")
    .split(",")
    .at(-1)
    .trim() || String(requete.socket.remoteAddress);
let essais = new Map();
let enTout = 0;
setInterval(() => ((essais = new Map()), (enTout = 0)), FENETRE).unref();

const page = (texte) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Lunedy</title><style>
* { box-sizing: border-box; } body { margin: 0; background: #4a2b9c; color: #fff; font: 17px/1.5 ui-sans-serif, system-ui, sans-serif; }
main { max-width: 27rem; margin: 0 auto; padding: 48px 20px; } h1 { margin: 0 0 8px; font-size: 28px; line-height: 1.15; } p { margin: 0; color: #dcd0fb; }
form { display: grid; gap: 8px; margin-top: 24px; } label { font-weight: 600; } input, button { min-height: 48px; padding: 0 18px; border: 0; border-radius: 12px; font: inherit; }
input { width: 100%; background: #fff; color: #231942; } button { justify-self: start; margin-top: 8px; border-radius: 24px; background: #ffc933; color: #231942; font-weight: 600; cursor: pointer; }
:focus-visible { outline: 3px solid #ffc933; outline-offset: 3px; } [role="alert"] { color: #fff; font-weight: 600; }
</style></head><body><main><h1>Lunedy ouvre bientôt</h1>${texte}</main></body></html>`;
const pageCode = (erreur = "") =>
  page(
    `<p>Le site est encore privé.</p><form method="get" action="/"><label for="code">Code d’accès</label><input id="code" name="code" type="password" autocomplete="off" required>${erreur ? `<p role="alert">${erreur}</p>` : ""}<button>Entrer</button></form>`,
  );

const POLITIQUE = "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

createServer((requete, reponse) => {
  const repondre = (statut, corps, entetes = {}) => {
    reponse.writeHead(statut, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": POLITIQUE,
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      ...(PUBLIQUE.protocol === "https:" ? { "strict-transport-security": "max-age=31536000" } : {}),
      ...(OUVERT ? {} : { "x-robots-tag": "noindex, nofollow" }),
      ...entetes,
    });
    reponse.end(requete.method === "HEAD" ? undefined : corps);
  };
  let adresse;
  try {
    adresse = new URL(requete.url ?? "/", PUBLIQUE);
  } catch {
    return repondre(400, page("<p>Adresse illisible.</p>"));
  }
  const chemin = adresse.pathname;
  if (chemin === "/api/sante") return repondre(200, '{"ok":true}', { "content-type": "application/json" });
  if (!["GET", "HEAD"].includes(requete.method ?? "")) return repondre(405, "", { allow: "GET, HEAD" });
  if (requete.headers.host !== PUBLIQUE.host) return repondre(OUVERT ? 301 : 302, "", { location: PUBLIQUE.origin + chemin + adresse.search });
  if (chemin === "/robots.txt") return repondre(200, `User-agent: *\n${OUVERT ? `Allow: /\n\nSitemap: ${PUBLIQUE.origin}/plan-du-site.xml` : "Disallow: /"}\n`, { "content-type": "text/plain" });

  const code = adresse.searchParams.get("code");
  if (!OUVERT && code !== null) {
    const ip = ipDe(requete);
    if ((essais.get(ip) ?? 0) >= ESSAIS_PAR_IP || enTout >= ESSAIS_EN_TOUT) return repondre(429, pageCode("Trop d’essais. Réessayez dans dix minutes."));
    if (!egal(code.trim(), SITE_CODE)) {
      essais.set(ip, (essais.get(ip) ?? 0) + 1);
      enTout++;
      return repondre(401, pageCode("Ce code n’est pas le bon."));
    }
    // Le code quitte l'adresse dès qu'il a servi
    return repondre(303, "", {
      location: PUBLIQUE.origin + chemin,
      "set-cookie": `${COOKIE}=${sceau}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86_400}${PUBLIQUE.protocol === "https:" ? "; Secure" : ""}`,
    });
  }
  if (!entre(requete)) return repondre(401, pageCode());

  const fichier = fichiers.get(chemin);
  if (!fichier) {
    const autre = chemin.replace(/(\/index)?(\.html)?\/?$/, "") || "/";
    if (autre !== chemin && fichiers.has(autre)) return repondre(301, "", { location: PUBLIQUE.origin + autre });
    return repondre(404, fichiers.get("/404")?.corps ?? "Page introuvable");
  }
  const accepte = String(requete.headers["accept-encoding"] ?? "");
  const encodage = ["br", "gzip"].find((e) => fichier[e] && accepte.includes(e));
  repondre(200, encodage ? fichier[encodage] : fichier.corps, {
    "content-type": fichier.type,
    "cache-control": OUVERT ? fichier.duree : fichier.duree.replace("public", "private"),
    vary: "accept-encoding",
    ...(encodage ? { "content-encoding": encodage } : {}),
  });
}).listen(Number(PORT), () => console.info(`[site] ${OUVERT ? "ouvert" : "fermé par un code"}, ${SITE_URL}`));

for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
