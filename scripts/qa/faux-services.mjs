#!/usr/bin/env node
// Faux services des essais locaux : rien ne sort de la machine.
//
//   1. Faux stockage, à la place de Cloudflare R2 : la petite part de l'API S3 que lit lib/r2.ts (adresses « chemin »
//      /<espace>/<clé>, GET, HEAD, PUT, DELETE, copie, liste d'un préfixe). Les signatures ne sont pas vérifiées.
//      Deux couches : `--base` (lecture seule, fournie par le dépôt : la vidéo d'exemple) et `--stockage` (ce que la
//      démo écrit : livrables, captures). Remettre la démo à zéro, c'est vider la seconde.
//   2. Faux courriel, à la place de Resend : POST /courriel/emails range le message dans `--courriels` et répond
//      { id }. La page /courriels les montre (le lien de connexion s'y clique).
//
// Aucune dépendance : node scripts/qa/faux-services.mjs --port 3211 --stockage … --base … --courriels … --espace …
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, relative, resolve, sep } from "node:path";

const options = Object.fromEntries(
  process.argv.slice(2).reduce((paires, mot, i, tous) => (mot.startsWith("--") ? [...paires, [mot.slice(2), tous[i + 1]]] : paires), []),
);
const PORT = Number(options.port ?? 3211);
const ESPACE = options.espace ?? "lms-demo";
const STOCKAGE = resolve(options.stockage ?? "stockage");
const BASE = options.base ? resolve(options.base) : null;
const COURRIELS = resolve(options.courriels ?? "courriels");
// Les réglages d'un objet (type, nom proposé) vivent à côté, dans un dossier que la liste ne montre pas
const META = join(STOCKAGE, ".meta");

const TYPES = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".mpegts": "video/mp2t",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, PUT, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "etag, content-length, content-range, accept-ranges",
};

const xml = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const html = xml;

// Chemin sur le disque d'une clé, jamais hors de sa racine (« .. », chemin absolu)
function cheminSous(racine, cle) {
  const chemin = resolve(racine, cle);
  if (chemin !== racine && !chemin.startsWith(racine + sep)) return null;
  if (cle.split("/").some((part) => part === ".." || part === "" || part === ".meta")) return null;
  return chemin;
}

const existe = (chemin) =>
  stat(chemin).then(
    (s) => (s.isFile() ? s : null),
    () => null,
  );

async function trouver(cle) {
  for (const racine of [STOCKAGE, BASE]) {
    if (!racine) continue;
    const chemin = cheminSous(racine, cle);
    const infos = chemin && (await existe(chemin));
    if (infos) return { chemin, infos, racine };
  }
  return null;
}

async function lireCorps(requete, plafond = 600 * 1024 * 1024) {
  const morceaux = [];
  let taille = 0;
  for await (const morceau of requete) {
    taille += morceau.length;
    if (taille > plafond) throw Object.assign(new Error("Corps trop gros"), { statut: 413 });
    morceaux.push(morceau);
  }
  return Buffer.concat(morceaux);
}

async function lister(racine, dossier = "") {
  const cles = [];
  const entrees = await readdir(join(racine, dossier), { withFileTypes: true }).catch(() => []);
  for (const entree of entrees) {
    if (entree.name === ".meta" || entree.name === ".DS_Store") continue;
    const cle = dossier ? `${dossier}/${entree.name}` : entree.name;
    if (entree.isDirectory()) cles.push(...(await lister(racine, cle)));
    else if (entree.isFile()) cles.push(cle);
  }
  return cles;
}

function repondre(reponse, statut, entetes = {}, corps = "") {
  reponse.writeHead(statut, { ...CORS, ...entetes });
  reponse.end(corps);
}

const erreurS3 = (reponse, statut, code, message) =>
  repondre(
    reponse,
    statut,
    { "content-type": "application/xml" },
    `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${xml(message)}</Message></Error>`,
  );

// ---------- Faux stockage ----------

async function stockage(requete, reponse, url) {
  const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const espace = segments.shift();
  if (espace !== ESPACE) return erreurS3(reponse, 404, "NoSuchBucket", `Espace inconnu : ${espace}`);
  const cle = segments.join("/");

  // Liste d'un préfixe (ListObjectsV2), une seule page
  if (!cle) {
    if (requete.method !== "GET") return erreurS3(reponse, 405, "MethodNotAllowed", "Méthode refusée");
    const prefixe = url.searchParams.get("prefix") ?? "";
    const cles = new Set(await lister(STOCKAGE));
    if (BASE) for (const c of await lister(BASE)) cles.add(c);
    const retenues = [...cles].filter((c) => c.startsWith(prefixe)).sort();
    const contenus = retenues.map((c) => `<Contents><Key>${xml(c)}</Key></Contents>`).join("");
    return repondre(
      reponse,
      200,
      { "content-type": "application/xml" },
      `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${xml(ESPACE)}</Name><Prefix>${xml(prefixe)}</Prefix><KeyCount>${retenues.length}</KeyCount><MaxKeys>1000</MaxKeys><IsTruncated>false</IsTruncated>${contenus}</ListBucketResult>`,
    );
  }

  const chemin = cheminSous(STOCKAGE, cle);
  if (!chemin) return erreurS3(reponse, 400, "InvalidArgument", "Clé refusée");
  const cheminMeta = join(META, `${cle}.json`);

  if (requete.method === "GET" || requete.method === "HEAD") {
    const objet = await trouver(cle);
    if (!objet) return erreurS3(reponse, 404, "NoSuchKey", `Objet introuvable : ${cle}`);
    const meta = objet.racine === STOCKAGE ? await readFile(cheminMeta, "utf8").then(JSON.parse, () => ({})) : {};
    const entetes = {
      "content-type": url.searchParams.get("response-content-type") ?? meta.type ?? TYPES[extname(cle).toLowerCase()] ?? "application/octet-stream",
      "accept-ranges": "bytes",
      etag: `"${createHash("md5").update(`${objet.infos.size}-${objet.infos.mtimeMs}`).digest("hex")}"`,
      "last-modified": objet.infos.mtime.toUTCString(),
    };
    const disposition = url.searchParams.get("response-content-disposition") ?? meta.disposition;
    if (disposition) entetes["content-disposition"] = disposition;

    const plage = /^bytes=(\d*)-(\d*)$/.exec(requete.headers.range ?? "");
    let debut = 0;
    let fin = objet.infos.size - 1;
    let statut = 200;
    if (plage && (plage[1] || plage[2])) {
      if (plage[1]) {
        debut = Number(plage[1]);
        if (plage[2]) fin = Math.min(fin, Number(plage[2]));
      } else debut = Math.max(0, objet.infos.size - Number(plage[2]));
      if (debut > fin) return repondre(reponse, 416, { "content-range": `bytes */${objet.infos.size}` });
      statut = 206;
      entetes["content-range"] = `bytes ${debut}-${fin}/${objet.infos.size}`;
    }
    entetes["content-length"] = String(objet.infos.size === 0 ? 0 : fin - debut + 1);
    reponse.writeHead(statut, { ...CORS, ...entetes });
    if (requete.method === "HEAD" || objet.infos.size === 0) return reponse.end();
    return createReadStream(objet.chemin, { start: debut, end: fin }).pipe(reponse);
  }

  if (requete.method === "PUT") {
    await mkdir(dirname(chemin), { recursive: true });
    const source = requete.headers["x-amz-copy-source"];
    if (source) {
      // Copie d'un objet de l'espace (CopyObject)
      const [espaceSource, ...reste] = String(source).split("/").filter(Boolean).map(decodeURIComponent);
      const origine = espaceSource === ESPACE ? await trouver(reste.join("/")) : null;
      if (!origine) return erreurS3(reponse, 404, "NoSuchKey", `Source introuvable : ${source}`);
      await copyFile(origine.chemin, chemin);
      const metaSource = join(META, `${reste.join("/")}.json`);
      if (origine.racine === STOCKAGE && (await existe(metaSource))) {
        await mkdir(dirname(cheminMeta), { recursive: true });
        await copyFile(metaSource, cheminMeta);
      }
      return repondre(
        reponse,
        200,
        { "content-type": "application/xml" },
        `<?xml version="1.0" encoding="UTF-8"?><CopyObjectResult><ETag>"copie"</ETag></CopyObjectResult>`,
      );
    }
    const corps = await lireCorps(requete);
    await writeFile(chemin, corps);
    await mkdir(dirname(cheminMeta), { recursive: true });
    await writeFile(cheminMeta, JSON.stringify({ type: requete.headers["content-type"], disposition: requete.headers["content-disposition"] }));
    return repondre(reponse, 200, { etag: `"${createHash("md5").update(corps).digest("hex")}"` });
  }

  if (requete.method === "DELETE") {
    await rm(chemin, { force: true });
    await rm(cheminMeta, { force: true });
    return repondre(reponse, 204);
  }

  // Envoi en plusieurs morceaux : plus utilisé par l'application depuis que les vidéos sont sur Vimeo
  return erreurS3(reponse, 501, "NotImplemented", "Le faux stockage de la démo ne sait pas faire cela");
}

// ---------- Faux courriel ----------

const dejaVus = new Map(); // clé d'idempotence → identifiant, comme Resend (un nouvel essai ne repart pas)

async function recevoirCourriel(requete, reponse) {
  const corps = JSON.parse((await lireCorps(requete, 20 * 1024 * 1024)).toString("utf8") || "{}");
  const cle = requete.headers["idempotency-key"];
  if (cle && dejaVus.has(cle)) return repondre(reponse, 200, { "content-type": "application/json" }, JSON.stringify({ id: dejaVus.get(cle) }));
  const id = randomUUID();
  if (cle) dejaVus.set(cle, id);
  const recu = new Date();
  await mkdir(COURRIELS, { recursive: true });
  await writeFile(
    join(COURRIELS, `${recu.toISOString().replace(/[:.]/g, "-")}_${id}.json`),
    JSON.stringify({ id, recu: recu.toISOString(), ...corps }, null, 1),
  );
  const a = [corps.to].flat().join(", ");
  console.info(`[courriel] ${recu.toISOString()} à ${a} : ${corps.subject}`);
  return repondre(reponse, 200, { "content-type": "application/json" }, JSON.stringify({ id }));
}

async function lireCourriels() {
  const fichiers = (await readdir(COURRIELS).catch(() => []))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse();
  return Promise.all(fichiers.slice(0, 300).map((f) => readFile(join(COURRIELS, f), "utf8").then(JSON.parse)));
}

const STYLE = `
  :root { color-scheme: light dark; --fond: #fafafa; --carte: #fff; --encre: #18181b; --encre2: #52525b; --filet: #e4e4e7; --marque: #b04308; }
  @media (prefers-color-scheme: dark) { :root { --fond: #0c0c0d; --carte: #161618; --encre: #f4f4f5; --encre2: #a1a1aa; --filet: #2c2c30; --marque: #f68b5e; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 860px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 22px; margin: 0 0 4px; letter-spacing: -0.01em; }
  p.chapo { color: var(--encre2); margin: 0 0 24px; }
  a { color: inherit; }
  ul { list-style: none; margin: 0; padding: 0; border: 1px solid var(--filet); border-radius: 12px; background: var(--carte); overflow: hidden; }
  li + li { border-top: 1px solid var(--filet); }
  li a { display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; padding: 12px 16px; text-decoration: none; }
  li a:hover { background: color-mix(in srgb, var(--encre) 5%, transparent); }
  .sujet { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .a, .heure { color: var(--encre2); font-size: 13px; }
  .heure { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .note { color: var(--encre2); font-size: 13px; margin: 16px 0 0; }
  h2 { font-size: 13px; font-weight: 600; color: var(--encre2); margin: 28px 0 8px; }
  .vide { border: 1px dashed var(--filet); border-radius: 12px; padding: 32px 20px; text-align: center; color: var(--encre2); }
  .retour { display: inline-block; margin-bottom: 16px; color: var(--encre2); font-size: 13px; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 0 0 16px; font-size: 14px; }
  dt { color: var(--encre2); }
  dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  iframe { width: 100%; height: 70vh; border: 1px solid var(--filet); border-radius: 12px; background: #fff; }
`;

const page = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${html(titre)}</title><style>${STYLE}</style></head><body><main>${corps}</main></body></html>`;

const heure = (iso) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function pagesCourriels(reponse, url) {
  const courriels = await lireCourriels();
  const [, , id, partie] = url.pathname.split("/");
  const entetes = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  if (!id) {
    const lignes = courriels
      .map(
        (c) =>
          `<li><a href="/courriels/${c.id}"><span class="sujet">${html(c.subject ?? "(sans objet)")}</span><span class="heure">${html(heure(c.recu))}</span><span class="a">à ${html([c.to].flat().join(", "))}</span></a></li>`,
      )
      .join("");
    return repondre(
      reponse,
      200,
      entetes,
      page(
        "E-mails de la démo",
        `<h1>E-mails de la démo</h1><p class="chapo">Tout ce que la démo envoie s'arrête ici : rien ne part vers une vraie boîte. <a href="/">Revenir à la démo</a></p>${
          lignes
            ? `<ul>${lignes}</ul>`
            : `<div class="vide">Aucun e-mail pour le moment. Demandez un lien de connexion ou donnez un accès : le message apparaîtra ici.</div>`
        }`,
      ),
    );
  }
  const courriel = courriels.find((c) => c.id === id);
  if (!courriel)
    return repondre(reponse, 404, entetes, page("Introuvable", `<a class="retour" href="/courriels">← Tous les e-mails</a><h1>E-mail introuvable</h1>`));
  if (partie === "corps") {
    // Le message, tel qu'envoyé, sans script ; ses liens s'ouvrent dans la fenêtre entière (l'application refuse les cadres)
    const corps = courriel.html
      ? `<base target="_top">${courriel.html}`
      : `<pre style="white-space:pre-wrap;font:14px/1.5 ui-sans-serif,system-ui">${html(courriel.text ?? "")}</pre>`;
    return repondre(reponse, 200, { ...entetes, "content-security-policy": "script-src 'none'; object-src 'none'" }, corps);
  }
  return repondre(
    reponse,
    200,
    entetes,
    page(
      courriel.subject ?? "E-mail",
      `<a class="retour" href="/courriels">← Tous les e-mails</a><h1>${html(courriel.subject ?? "(sans objet)")}</h1><dl><dt>De</dt><dd>${html(courriel.from ?? "")}</dd><dt>À</dt><dd>${html([courriel.to].flat().join(", "))}</dd><dt>Reçu</dt><dd>${html(heure(courriel.recu))}</dd></dl><iframe title="Message" src="/courriels/${courriel.id}/corps"></iframe>`,
    ),
  );
}

// ---------- Aiguillage ----------

const serveur = createServer(async (requete, reponse) => {
  try {
    const url = new URL(requete.url ?? "/", `http://${requete.headers.host ?? "localhost"}`);
    if (requete.method === "OPTIONS") return repondre(reponse, 204);
    if (url.pathname === "/sante")
      return repondre(reponse, 200, { "content-type": "application/json" }, JSON.stringify({ ok: true, service: "faux-services" }));
    if (url.pathname === "/courriel/emails" && requete.method === "POST") return await recevoirCourriel(requete, reponse);
    if (url.pathname === "/courriels" || url.pathname.startsWith("/courriels/")) return await pagesCourriels(reponse, url);
    if (url.pathname === "/") return repondre(reponse, 302, { location: "/courriels" });
    if (url.pathname === "/favicon.ico") return repondre(reponse, 204);
    if (url.pathname.startsWith("/courriel/"))
      return repondre(
        reponse,
        404,
        { "content-type": "application/json" },
        JSON.stringify({ name: "not_found", message: "Le faux courriel de la démo ne connaît que l'envoi", statusCode: 404 }),
      );
    return await stockage(requete, reponse, url);
  } catch (erreur) {
    console.error("[faux-services]", erreur);
    if (!reponse.headersSent) repondre(reponse, erreur?.statut ?? 500, { "content-type": "text/plain; charset=utf-8" }, "Erreur du faux service de la démo");
    else reponse.end();
  }
});

await mkdir(STOCKAGE, { recursive: true });
await mkdir(COURRIELS, { recursive: true });
// Jamais ouvert au réseau : la démo ne sert que cette machine
serveur.listen(PORT, "127.0.0.1", () => {
  console.info(
    `[faux-services] prêt sur http://127.0.0.1:${PORT} (espace « ${ESPACE} », stockage ${relative(process.cwd(), STOCKAGE) || "."}${BASE ? `, base ${relative(process.cwd(), BASE)}` : ""})`,
  );
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    serveur.close(() => process.exit(0));
    // Sans cela, une connexion gardée ouverte par l'application retient l'arrêt
    serveur.closeAllConnections?.();
  });
