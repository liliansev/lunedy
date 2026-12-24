#!/usr/bin/env node
// Démo de Lunedy : l'application, ses faux services, sa base et sa page d'entrée, sur un seul port. Notice :
// scripts/demo/README.md.
//
//   node scripts/demo/demarrer.mjs --construire    compile l'application pour la démo
//   node scripts/demo/demarrer.mjs                 la remet à neuf, puis l'ouvre
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { creerPortail } from "./portail.mjs";

const RACINE = resolve(import.meta.dirname, "../..");
const CONSTRUIRE = process.argv.includes("--construire");
const BASE = "lunedy_demo";
const HEURE_REMISE = 4;
const LOCAUX = ["127.0.0.1", "localhost"];

const PORT = Number(process.env.PORT ?? 3210);
const PORTS = { application: PORT + 11, services: PORT + 12, facturation: PORT + 13, postgres: PORT + 14 };
const DEMO_URL = new URL(process.env.DEMO_URL ?? `http://localhost:${PORT}`).origin;
const CODE = process.env.DEMO_CODE?.trim() ?? "";
const DOSSIER = resolve(process.env.DEMO_DOSSIER ?? join(tmpdir(), "lunedy-demo"));
const VERSION = join(RACINE, ".next/demo.json");
const ROLES = join(DOSSIER, "roles.json");

function arret(message) {
  console.error(`[démo] ${message}`);
  process.exit(1);
}

// ---------- Gardes ----------

// Next lit les fichiers .env du dossier : une vraie clé y ferait sortir la démo de la machine
const fichiersEnv = readdirSync(RACINE).filter((nom) => /^\.env(\..+)?$/.test(nom) && nom !== ".env.example");
if (fichiersEnv.length) arret(`refuse de tourner à côté de ${fichiersEnv.join(", ")} : clonez le dépôt dans un dossier neuf.`);
if (!CONSTRUIRE && !LOCAUX.includes(new URL(DEMO_URL).hostname) && CODE.length < 8) arret("DEMO_CODE : au moins 8 caractères dès que la démo est publique.");
const postgresFourni = process.env.DEMO_POSTGRES_URL ? new URL(process.env.DEMO_POSTGRES_URL) : null;
if (postgresFourni && !LOCAUX.includes(postgresFourni.hostname)) arret("DEMO_POSTGRES_URL : un PostgreSQL de cette machine seulement.");

// ---------- Environnement ----------

// L'application ne reçoit que ce qui est écrit ici : aucune variable du serveur ne lui parvient, donc aucune vraie clé
const { PATH, HOME, LANG } = process.env;
const SOCLE = { PATH, HOME, LANG, TZ: "Europe/Paris", NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", CHECKPOINT_DISABLE: "1" };
const secret = () => randomBytes(32).toString("hex");
const adressePostgres = (base) => {
  const url = new URL(postgresFourni ?? `postgresql://demo@127.0.0.1:${PORTS.postgres}/postgres`);
  url.pathname = `/${base}`;
  return url.href;
};
const local = (port) => `http://127.0.0.1:${port}`;
const ENV_APPLICATION = {
  ...SOCLE,
  DATABASE_URL: adressePostgres(BASE),
  BETTER_AUTH_URL: DEMO_URL,
  BETTER_AUTH_SECRET: secret(),
  AUTOMATION_API_KEY: secret(),
  RESEND_API_KEY: "re_demo_rien_ne_part",
  RESEND_BASE_URL: `${local(PORTS.services)}/courriel`,
  EMAIL_FROM: "Formations Exemple <formations@formations.example>",
  EMAIL_FACULTATIFS_PAR_JOUR: "500",
  R2_ENDPOINT: `${DEMO_URL}/demo/stockage`,
  R2_ACCESS_KEY_ID: "demo-000000000000",
  R2_SECRET_ACCESS_KEY: secret(),
  R2_BUCKET: "lunedy-demo",
  FACTURATION_API_ESSAI: local(PORTS.facturation),
  MARQUE_NOM: "Lunedy",
  MARQUE_CONTACT: "contact@formations.example",
  REGLAGES_LUS_A_LA_CONSTRUCTION: "1",
  DEMO_URL,
  DEMO_ROLES: ROLES,
  DEMO_APPLICATION: local(PORTS.application),
  DEMO_STOCKAGE: local(PORTS.services),
};
const SANS_SORTIE = { NODE_OPTIONS: `--import ${pathToFileURL(join(RACINE, "scripts/demo/sans-sortie.mjs")).href}` };

// ---------- Processus ----------

const enMarche = new Map();
let fermeture = false;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function lancer(nom, commande, args, env) {
  const processus = spawn(commande, args, { cwd: RACINE, env, stdio: ["ignore", "inherit", "inherit"] });
  enMarche.set(nom, processus);
  processus.once("close", () => enMarche.get(nom) === processus && enMarche.delete(nom));
  return processus;
}
async function mener(nom, args, env) {
  const debut = Date.now();
  const processus = lancer(nom, process.execPath, args, env);
  const code = await new Promise((fin) => processus.once("close", fin));
  if (code !== 0) throw new Error(`${nom} : sortie ${code}`);
  console.info(`[démo] ${nom} : ${Math.round((Date.now() - debut) / 1000)} s`);
}
async function arreter(nom, signal = "SIGTERM") {
  const processus = enMarche.get(nom);
  if (!processus || processus.exitCode !== null) return;
  const fini = new Promise((r) => processus.once("close", r));
  processus.kill(signal);
  const force = setTimeout(() => processus.kill("SIGKILL"), 8000);
  await fini;
  clearTimeout(force);
}
async function attendre(quoi, pret, delai = 60_000) {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    if (await pret().catch(() => false)) return;
    await pause(200);
  }
  throw new Error(`${quoi} ne répond pas après ${delai / 1000} s`);
}
const repond = (url) => async () => (await fetch(url, { signal: AbortSignal.timeout(2000) })).status < 500;

// ---------- Base ----------

async function requete(base, texte, valeurs) {
  const client = new pg.Client({ connectionString: adressePostgres(base) });
  await client.connect();
  try {
    return await client.query(texte, valeurs);
  } finally {
    await client.end();
  }
}

// PostgreSQL embarqué, dans le dossier de la démo : rien n'y dure plus longtemps que le conteneur
async function ouvrirPostgres() {
  if (postgresFourni) return;
  const debian = "/usr/lib/postgresql";
  const outils =
    process.env.DEMO_POSTGRES_BIN ??
    (existsSync(debian)
      ? join(debian, readdirSync(debian).sort((a, b) => Number(b) - Number(a))[0], "bin")
      : arret("PostgreSQL est introuvable : donnez DEMO_POSTGRES_BIN ou DEMO_POSTGRES_URL."));
  const donnees = join(DOSSIER, "postgres");
  await rm(donnees, { recursive: true, force: true });
  const creation = spawn(join(outils, "initdb"), ["-D", donnees, "-U", "demo", "-A", "trust", "-E", "UTF8", "--locale=C.UTF-8", "--no-sync"], {
    env: SOCLE,
    stdio: ["ignore", "ignore", "inherit"],
  });
  if (await new Promise((fin) => creation.once("close", fin))) throw new Error("initdb a échoué (il refuse le compte root)");
  const reglages = [`listen_addresses=127.0.0.1`, `port=${PORTS.postgres}`, `unix_socket_directories=${DOSSIER}`, "fsync=off", "shared_buffers=128MB"];
  const serveur = lancer("postgres", join(outils, "postgres"), ["-D", donnees, ...reglages.flatMap((r) => ["-c", r])], SOCLE);
  serveur.once("close", () => fermeture || arret("PostgreSQL s'est arrêté."));
}

const TSX = join(RACINE, "node_modules/tsx/dist/cli.mjs");
async function remplir() {
  const seeds = {
    ...SOCLE,
    DATABASE_URL: adressePostgres(BASE),
    ADMIN_EMAIL: "camille.durand@formations.example",
    ADMIN_NOM: "Camille Durand",
    MARQUE_NOM: "Lunedy",
  };
  await requete("postgres", `DROP DATABASE IF EXISTS ${BASE} WITH (FORCE)`);
  await requete("postgres", `CREATE DATABASE ${BASE}`);
  await mener("migrations", ["node_modules/prisma/build/index.js", "migrate", "deploy"], seeds);
  for (const nom of ["seed", "seed-demo", "seed-eleves-demo", "seed-stats-demo", "seed-qualiopi"]) await mener(nom, [TSX, `prisma/${nom}.ts`], seeds);
  await mener("données de la démo", [TSX, "--require", "./scripts/demo/hors-de-next.cjs", "scripts/demo/donnees.ts"], {
    ...ENV_APPLICATION,
    ...SANS_SORTIE,
  });
}

// ---------- Remise à neuf ----------

const etat = { pret: false, premier: true, remiseLe: 0 };

async function ouvrirServices() {
  const dossiers = { stockage: join(DOSSIER, "stockage"), courriels: join(DOSSIER, "courriels") };
  for (const dossier of Object.values(dossiers)) await rm(dossier, { recursive: true, force: true });
  await mkdir(DOSSIER, { recursive: true });
  const options = { port: PORTS.services, espace: "lunedy-demo", base: "scripts/demo/stockage", ...dossiers };
  lancer("faux services", process.execPath, ["scripts/qa/faux-services.mjs", ...Object.entries(options).flatMap(([c, v]) => [`--${c}`, String(v)])], SOCLE);
  lancer("fausse facturation", process.execPath, [TSX, "scripts/qa/fausse-facturation.ts", String(PORTS.facturation)], SOCLE);
  await attendre("les faux services", repond(`${local(PORTS.services)}/sante`));
  await attendre("la fausse facturation", repond(local(PORTS.facturation)));
}

function ouvrirApplication() {
  const args = ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(PORTS.application)];
  const processus = lancer("application", process.execPath, args, { ...ENV_APPLICATION, ...SANS_SORTIE });
  processus.once("close", async () => {
    // Arrêt imprévu : relancée ; pendant une remise à neuf ou à la fermeture, l'arrêt est voulu
    if (fermeture || !etat.pret) return;
    console.error("[démo] l'application s'est arrêtée : relancée");
    await pause(1000);
    if (etat.pret && !fermeture) ouvrirApplication();
  });
}

let enCours = null;
function remettre() {
  enCours ??= (async () => {
    const debut = Date.now();
    etat.pret = false;
    for (;;) {
      try {
        for (const nom of ["application", "faux services", "fausse facturation"]) await arreter(nom);
        await rm(join(RACINE, ".next/server/route-cache"), { recursive: true, force: true });
        await ouvrirServices();
        await remplir();
        ouvrirApplication();
        await attendre("l'application", async () => (await fetch(`${local(PORTS.application)}/api/sante`)).ok);
        break;
      } catch (e) {
        if (fermeture) return;
        // La santé passe en échec : l'hébergeur le voit, et peut relancer le conteneur
        etat.premier = true;
        console.error("[démo] remise à neuf échouée, nouvel essai dans une minute", e);
        await pause(60_000);
      }
    }
    Object.assign(etat, { pret: true, premier: false, remiseLe: Date.now() });
    console.info(`[démo] prête en ${Math.round((Date.now() - debut) / 1000)} s : ${DEMO_URL}/demo`);
  })().finally(() => (enCours = null));
  return enCours;
}

// Chaque nuit à 4 h, heure de Paris : les dates de la démo restent autour d'aujourd'hui
const aParis = (date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
};
function surveillerLaNuit() {
  setInterval(() => {
    if (!etat.pret) return;
    const maintenant = aParis(new Date());
    const derniere = aParis(new Date(etat.remiseLe));
    const faite = derniere.jour === maintenant.jour && derniere.heure >= HEURE_REMISE;
    if (maintenant.heure >= HEURE_REMISE && !faite) void remettre();
  }, 60_000);
}

// Jeton de connexion d'un rôle, posé en base comme le ferait un lien reçu par e-mail
async function entrer(role) {
  const id = JSON.parse(await readFile(ROLES, "utf8"))[role];
  const { rows } = await requete(BASE, 'SELECT email FROM "user" WHERE id = $1', [id]);
  if (!rows[0]) throw new Error(`compte du rôle ${role} introuvable`);
  // Passer d'un rôle à l'autre ouvre plusieurs connexions de suite : la limite de l'application compterait un abus. Le
  // code de la démo a sa propre limite (portail.mjs).
  await requete(BASE, 'DELETE FROM "rateLimit"');
  const jeton = randomBytes(24).toString("hex");
  await requete(BASE, 'INSERT INTO "verification" (id, identifier, value, "expiresAt", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, now(), now())', [
    randomUUID(),
    `magic-link:${jeton}`,
    JSON.stringify({ type: "magic-link", email: rows[0].email }),
    new Date(Date.now() + 5 * 60_000),
  ]);
  return jeton;
}

// ---------- Marche ----------

async function fermer(code) {
  if (fermeture) return;
  fermeture = true;
  await Promise.all([...enMarche.keys()].filter((nom) => nom !== "postgres").map((nom) => arreter(nom)));
  await arreter("postgres", "SIGINT");
  process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => void fermer(0));

await mkdir(DOSSIER, { recursive: true });
await ouvrirPostgres();
await attendre("PostgreSQL", async () => !!(await requete("postgres", "SELECT 1")));

if (CONSTRUIRE) {
  try {
    await ouvrirServices();
    await remplir();
    await mener("compilation", ["node_modules/next/dist/bin/next", "build"], ENV_APPLICATION);
    await writeFile(VERSION, JSON.stringify({ url: DEMO_URL }));
    await fermer(0);
  } catch (e) {
    console.error("[démo]", e);
    await fermer(1);
  }
} else {
  // L'adresse publique est inscrite dans l'application à la compilation
  const compilee = existsSync(VERSION) ? JSON.parse(readFileSync(VERSION, "utf8")).url : null;
  if (compilee !== DEMO_URL) arret(`compilée pour ${compilee ?? "aucune adresse"}, lancée pour ${DEMO_URL} : relancez avec --construire.`);
  creerPortail({ url: DEMO_URL, code: CODE, application: PORTS.application, services: PORTS.services, entrer, remettre: () => void remettre(), etat }).listen(
    PORT,
    () => console.info(`[démo] porte d'entrée sur le port ${PORT}`),
  );
  await remettre();
  surveillerLaNuit();
}
