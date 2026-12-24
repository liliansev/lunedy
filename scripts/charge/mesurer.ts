// Test de charge d'une installation multi-organismes LOCALE, garnie par scripts/charge/semer.ts (voir README.md).
//   REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… BETTER_AUTH_SECRET=… [PG_ADMIN_URL=…] \
//   pnpm exec tsx --conditions=react-server scripts/charge/mesurer.ts --port 3300 --debit 20 --duree 60 [--pid <serveur>[,<processus>…]] [--sortie mesures.json]
// Débit imposé : les pages partent à l'heure dite, que les précédentes soient revenues ou non, comme de vrais visiteurs ;
// un serveur qui ne suit plus se voit aux temps qui montent. Chaque page est lue jusqu'au bout. Une page compte en échec
// si son statut n'est pas 200, si elle porte une erreur de rendu, ou si le nom d'un AUTRE organisme y paraît.
import { appendFileSync, readFileSync } from "node:fs";
import { Agent, request } from "node:http";
import { createHmac } from "node:crypto";
import { parseArgs } from "node:util";
import { Client } from "pg";
import { lireRegistre, type Organisme, organismesActifs } from "../../lib/organisme/registre";
import { secretOrganisme } from "../../lib/organisme/secret";

const { values: v } = parseArgs({
  options: {
    port: { type: "string", default: "3300" },
    debit: { type: "string", default: "20" },
    duree: { type: "string", default: "60" },
    chauffe: { type: "string", default: "15" },
    pid: { type: "string" },
    nom: { type: "string", default: "essai" },
    sortie: { type: "string" },
  },
});
const DEBIT = Number(v.debit);
const DUREE_S = Number(v.duree);
const CHAUFFE_S = Number(v.chauffe);
const LIMITE_MS = 30_000;

type Site = { org: Organisme; apprenants: number; secret: string };
type Page = { nom: string; poids: number; admin?: boolean; chemin: (i: number) => string };

// Part de chaque page, calée sur un usage de cours en ligne : on ouvre surtout des leçons
const PAGES: Page[] = [
  { nom: "élève · accueil", poids: 22, chemin: () => "/" },
  { nom: "élève · formation", poids: 18, chemin: (i) => `/formations/formation-${1 + (i % 4)}` },
  { nom: "élève · leçon", poids: 32, chemin: (i) => `/formations/formation-${1 + (i % 4)}/lecon-1-${1 + (i % 8)}` },
  { nom: "élève · parcours", poids: 6, chemin: () => "/parcours" },
  { nom: "élève · recherche", poids: 6, chemin: () => "/recherche?q=theme" },
  { nom: "admin · accueil", poids: 4, admin: true, chemin: () => "/admin" },
  { nom: "admin · élèves", poids: 4, admin: true, chemin: () => "/admin/eleves" },
  { nom: "admin · élèves, recherche", poids: 2, admin: true, chemin: () => "/admin/eleves?q=apprenant" },
  { nom: "admin · fiche", poids: 2, admin: true, chemin: (i) => `/admin/eleves/e${i}` },
  { nom: "admin · sessions", poids: 2, admin: true, chemin: () => "/admin/sessions" },
  { nom: "admin · statistiques", poids: 2, admin: true, chemin: () => "/admin/statistiques" },
];

const agent = new Agent({ keepAlive: true, maxSockets: 2000 });
const cookie = (jeton: string, secret: string) =>
  `better-auth.session_token=${encodeURIComponent(`${jeton}.${createHmac("sha256", secret).update(jeton).digest("base64")}`)}`;

type Mesure = { page: string; org: string; ms: number; echec: string | null };

function demander(site: Site, page: Page, i: number): Promise<Mesure> {
  const slug = site.org.slug;
  const debut = performance.now();
  return new Promise((resoudre) => {
    const fin = (echec: string | null) => resoudre({ page: page.nom, org: slug, ms: performance.now() - debut, echec });
    const req = request(
      {
        host: "127.0.0.1",
        port: Number(v.port),
        path: page.chemin(i),
        agent,
        timeout: LIMITE_MS,
        headers: {
          host: `${site.org.hotePrincipal}:${v.port}`,
          cookie: cookie(`charge-${page.admin ? "admin" : `e${i}`}-${slug}`, site.secret),
          accept: "text/html",
        },
      },
      (rep) => {
        const morceaux: Buffer[] = [];
        rep.on("data", (m: Buffer) => morceaux.push(m));
        rep.on("error", () => fin("coupure"));
        rep.on("end", () => {
          const html = Buffer.concat(morceaux).toString("utf8");
          if (rep.statusCode !== 200) return fin(`statut ${rep.statusCode}`);
          if (html.includes("$RX(")) return fin("erreur de rendu");
          const noms = new Set(html.match(/charge-\d{2,3}/g) ?? []);
          if (!noms.has(slug)) return fin("nom de l'organisme absent");
          if (noms.size > 1) return fin(`FUITE : ${[...noms].filter((n) => n !== slug).join(", ")}`);
          fin(null);
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("délai")));
    req.on("error", (e) => fin(e.message === "délai" ? `plus de ${LIMITE_MS / 1000} s` : "connexion refusée ou coupée"));
    req.end();
  });
}

const tirer = <T extends { poids: number }>(liste: T[], total: number) => {
  let x = Math.random() * total;
  return liste.find((e) => (x -= e.poids) < 0) ?? liste[0];
};
const centile = (valeurs: number[], p: number) => (valeurs.length ? Math.round(valeurs[Math.min(valeurs.length - 1, Math.floor(valeurs.length * p))]) : 0);
const resume = (ms: Mesure[]) => {
  const t = ms.map((m) => m.ms).sort((a, b) => a - b);
  return {
    pages: ms.length,
    mediane: centile(t, 0.5),
    p95: centile(t, 0.95),
    p99: centile(t, 0.99),
    max: Math.round(t.at(-1) ?? 0),
    echecs: ms.filter((m) => m.echec).length,
  };
};

async function main() {
  await lireRegistre();
  const orgs = organismesActifs().filter((o) => /^charge-\d+$/.test(o.slug));
  if (!orgs.length) throw new Error("aucun organisme de charge au registre : lancer scripts/charge/semer.ts d'abord");
  const sites: (Site & { poids: number })[] = [];
  for (const org of orgs) {
    // Par le compte d'administration s'il est donné : ses places réservées passent même quand l'application a tout pris
    const url = new URL(process.env.PG_ADMIN_URL ?? org.urlBase);
    url.pathname = new URL(org.urlBase).pathname;
    const c = new Client({ connectionString: url.toString() });
    await c.connect();
    const { rows } = await c.query<{ n: number }>(`select count(*)::int as n from "user" where role = 'ELEVE'`);
    await c.end();
    sites.push({ org, apprenants: rows[0].n, secret: secretOrganisme(org), poids: rows[0].n });
  }
  const total = sites.reduce((t, s) => t + s.apprenants, 0);
  const totalPages = PAGES.reduce((t, p) => t + p.poids, 0);

  // Témoins du serveur : connexions Postgres ouvertes, mémoire du processus
  const pg = process.env.PG_ADMIN_URL ? new Client({ connectionString: process.env.PG_ADMIN_URL }) : null;
  await pg?.connect();
  let connexions = 0;
  let memoireMo = 0;
  const temoin = setInterval(async () => {
    if (v.pid) {
      const ko = v.pid.split(",").reduce((total, pid) => total + Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0), 0);
      memoireMo = Math.max(memoireMo, Math.round(ko / 1024));
    }
    const lu = await pg?.query<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname like 'lms_org%'").catch(() => null);
    if (lu) connexions = Math.max(connexions, lu.rows[0].n);
  }, 500);

  const mesures: Mesure[] = [];
  const enCours = new Set<Promise<void>>();
  const t0 = performance.now();
  const nombre = Math.round(DEBIT * (CHAUFFE_S + DUREE_S));
  let enCoursMax = 0;
  for (let k = 0; k < nombre; k++) {
    const attente = t0 + (k * 1000) / DEBIT - performance.now();
    if (attente > 0) await new Promise((r) => setTimeout(r, attente));
    const page = tirer(PAGES, totalPages);
    // Un apprenant tiré parmi tous ; un administrateur, parmi les organismes. Rangs 0 à 5 : ceux qui suivent
    const site = page.admin ? sites[Math.floor(Math.random() * sites.length)] : tirer(sites, total);
    let i = 1 + Math.floor(Math.random() * site.apprenants);
    if (i % 10 > 5) i = Math.max(1, i - 5);
    const mesuree = k >= DEBIT * CHAUFFE_S;
    const p: Promise<void> = demander(site, page, i).then((m) => {
      enCours.delete(p);
      if (mesuree) mesures.push(m);
    });
    enCours.add(p);
    enCoursMax = Math.max(enCoursMax, enCours.size);
  }
  await Promise.all(enCours);
  const dureeReelle = (performance.now() - t0) / 1000 - CHAUFFE_S;
  clearInterval(temoin);
  await pg?.end();

  const tout = resume(mesures);
  const bilan = {
    nom: v.nom,
    organismes: sites.length,
    apprenants: total,
    debitDemande: DEBIT,
    debitServi: Math.round((mesures.length / dureeReelle) * 10) / 10,
    ...tout,
    enCoursMax,
    connexionsMax: connexions,
    memoireMo,
    causes: Object.fromEntries(
      Object.entries(
        Object.groupBy(
          mesures.filter((m) => m.echec),
          (m) => m.echec ?? "",
        ),
      ).map(([c, l]) => [c, l?.length ?? 0]),
    ),
    parPage: PAGES.map((p) => ({ page: p.nom, ...resume(mesures.filter((m) => m.page === p.nom)) })),
  };
  const { parPage, causes, ...ligne } = bilan;
  console.table([ligne]);
  console.table(parPage);
  if (tout.echecs) console.log("échecs :", causes);
  if (v.sortie) appendFileSync(v.sortie, `${JSON.stringify(bilan)}\n`);
  process.exit(Object.keys(causes).some((c) => c.startsWith("FUITE")) ? 2 : 0);
}

main().catch((erreur) => {
  console.error("[mesurer] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
