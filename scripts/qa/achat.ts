// Essai automatique d'un achat, du paiement à la première leçon : ce que vit un acheteur, rejoué à chaque pull request
// (.github/workflows/essai-achat.yml) et à la demande. Rien de réel n'y passe : une base neuve, effacée à la fin, de
// faux services à la place de Resend et de R2, des événements Creem fictifs signés avec un secret tiré au hasard, et
// aucune clé. ESSAI_POSTGRES_URL=postgresql://utilisateur@127.0.0.1:5432/postgres pnpm test:achat [--sans-construire]
// [--garder] ESSAI_POSTGRES_URL : un PostgreSQL de cette machine, avec un compte qui peut créer une base (toute autre
// adresse est refusée). --sans-construire : reprend la compilation déjà dans .next. --garder : laisse la base et les
// journaux. Sortie 1 au premier échec constaté, après avoir déroulé tous les contrôles.
import { type ChildProcess, spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createWriteStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { parse } from "dotenv";
import { PrismaClient } from "../../generated/prisma/client";

const { values: options } = parseArgs({ options: { "sans-construire": { type: "boolean" }, garder: { type: "boolean" } } });

const RACINE = resolve(__dirname, "../..");
const MINUTE = 60_000;
const HEURE = 60 * MINUTE;

const OFFRE = "Formation d’essai";
const PRODUIT = "prod_essai_achat";
const ACHETEUR = "camille.durand@essai.test";
const CONTACT = "equipe@essai.test";

// ---------- Compte rendu ----------

let reussis = 0;
const echecs: string[] = [];
function verifier(nom: string, ok: boolean, detail: unknown = "") {
  if (ok) reussis++;
  else echecs.push(nom);
  console.log(
    `${ok ? "ok    " : "ÉCHEC "} ${nom}${!ok && detail !== "" ? `\n        obtenu : ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`,
  );
}
const partie = (nom: string) => console.log(`\n${nom}`);

// ---------- Machine d'essai ----------

function serveurPostgres() {
  const brut = process.env.ESSAI_POSTGRES_URL;
  if (!brut) throw new Error("ESSAI_POSTGRES_URL manque : l'adresse d'un PostgreSQL de cette machine (voir l'en-tête de ce script).");
  const url = new URL(brut);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw new Error(`ESSAI_POSTGRES_URL vise ${url.hostname} : cet essai ne tourne que sur cette machine.`);
  return url;
}

const portLibre = () =>
  new Promise<number>((donner, refuser) => {
    const prise = createServer();
    prise.once("error", refuser);
    prise.listen(0, "127.0.0.1", () => {
      const adresse = prise.address();
      prise.close(() => (adresse && typeof adresse === "object" ? donner(adresse.port) : refuser(new Error("aucun port libre"))));
    });
  });

// L'application ne reçoit que ce qui est écrit ici. Next lit aussi les fichiers .env du dossier : chacune de leurs clés est
// posée vide, pour qu'une clé de développement ou de production ne serve jamais à l'essai.
function environnement(poses: Record<string, string>): NodeJS.ProcessEnv {
  const desFichiers = [".env", ".env.local", ".env.production", ".env.production.local"]
    .map((nom) => join(RACINE, nom))
    .filter(existsSync)
    .flatMap((chemin) => Object.keys(parse(readFileSync(chemin))));
  const { PATH, HOME, TMPDIR, LANG, CI } = process.env;
  return {
    NODE_ENV: "production",
    PATH,
    HOME,
    TMPDIR,
    LANG,
    CI,
    TZ: "Europe/Paris",
    NEXT_TELEMETRY_DISABLED: "1",
    ...Object.fromEntries(desFichiers.map((cle) => [cle, ""])),
    ...poses,
  };
}

const enMarche: ChildProcess[] = [];
function lancer(nom: string, args: string[], env: NodeJS.ProcessEnv, dossier: string) {
  const journal = createWriteStream(join(dossier, `${nom}.log`), { flags: "a" });
  const processus = spawn(process.execPath, args, { cwd: RACINE, env, stdio: ["ignore", "pipe", "pipe"] });
  processus.stdout.pipe(journal);
  processus.stderr.pipe(journal);
  enMarche.push(processus);
  return processus;
}

async function mener(nom: string, args: string[], env: NodeJS.ProcessEnv, dossier: string) {
  const debut = Date.now();
  const code = await new Promise<number | null>((fin) => lancer(nom, args, env, dossier).once("close", fin));
  if (code !== 0) throw new Error(`${nom} : sortie ${code}\n${readFileSync(join(dossier, `${nom}.log`), "utf8").slice(-3000)}`);
  console.log(`${nom} : ${Math.round((Date.now() - debut) / 1000)} s`);
}

async function attendre(quoi: string, pret: () => Promise<boolean>, delai = 60_000) {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    if (await pret().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${quoi} ne répond pas après ${delai / 1000} s`);
}

async function arreter() {
  await Promise.all(
    enMarche
      .filter((p) => p.exitCode === null && p.signalCode === null)
      .map((p) => {
        const fini = new Promise((r) => p.once("close", r));
        p.kill("SIGTERM");
        const force = setTimeout(() => p.kill("SIGKILL"), 5000);
        return fini.finally(() => clearTimeout(force));
      }),
  );
}

// ---------- Ce qui se vend ----------

// Deux formations : celle de l'offre, et une autre que l'achat ne doit pas ouvrir.
async function semer(prisma: PrismaClient) {
  const formation = (slug: string, titre: string) =>
    prisma.formation.create({
      data: {
        slug,
        titre,
        statut: "PUBLIEE",
        publieeLe: new Date(),
        modules: {
          create: {
            titre: "Premiers pas",
            position: 0,
            lecons: {
              create: ["Bienvenue", "La suite"].map((nom, position) => ({
                slug: `${slug}-${position}`,
                titre: `${nom} (${titre})`,
                type: "TEXTE" as const,
                statut: "PUBLIEE" as const,
                publieeLe: new Date(),
                position,
                contenuMd: `Texte de la leçon ${slug}-${position}.`,
              })),
            },
          },
        },
      },
      select: { id: true },
    });
  const vendue = await formation("vendue", "Formation vendue");
  const autre = await formation("autre", "Formation non achetée");
  const tag = await prisma.tag.create({
    data: { cle: "vendue", nom: "Accès vendu", couleur: "SARCELLE", formations: { connect: vendue } },
    select: { id: true },
  });
  await prisma.tag.create({ data: { cle: "autre", nom: "Accès non vendu", couleur: "ORANGE", formations: { connect: autre } } });
  await prisma.offre.create({
    data: {
      nom: OFFRE,
      slug: "formation-essai",
      publiee: true,
      tags: { connect: tag },
      formules: {
        create: {
          formule: "UNIQUE-100",
          mode: "UNIQUE",
          prixCentimes: 100,
          fournisseur: "CREEM",
          creemProduitId: PRODUIT,
          lienPaiement: "https://exemple.invalid/paiement",
        },
      },
    },
  });
  // Un élève déjà inscrit : son lien demandé sur la page de connexion garde sa durée de 15 minutes.
  await prisma.user.create({ data: { id: "eleve-inscrit", name: "Alix Martin", email: "alix.martin@essai.test", emailVerified: true } });
}

// ---------- L'essai ----------

async function essayer(prisma: PrismaClient, { site, secret, cle, courriels }: { site: string; secret: string; cle: string; courriels: string }) {
  type Courriel = { to: string | string[]; subject: string; text: string; html: string };
  const recus = (adresse: string) =>
    readdirSync(courriels)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => JSON.parse(readFileSync(join(courriels, f), "utf8")) as Courriel)
      .filter((c) => [c.to].flat().some((a) => a.includes(adresse)));

  // Texte visible d'une page : balises et scripts retirés, espaces insécables ramenées à des espaces
  async function page(chemin: string, cookie = "") {
    const reponse = await fetch(new URL(chemin, site), { redirect: "manual", headers: cookie ? { cookie } : {} });
    const html = await reponse.text();
    const texte = html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;/g, "'")
      .replace(/[\u00a0\u202f\u2009\s]+/g, " ");
    return { statut: reponse.status, vers: reponse.headers.get("location"), texte, html };
  }

  const paiement = (checkout: string, { produit = PRODUIT, email = ACHETEUR, evenement = `evt_${randomBytes(8).toString("hex")}` } = {}) =>
    JSON.stringify({
      id: evenement,
      eventType: "checkout.completed",
      created_at: Date.now(),
      object: {
        id: checkout,
        object: "checkout",
        product: { id: produit, name: OFFRE },
        customer: { email, name: "Camille Durand" },
        order: { status: "paid", amount: 100, amount_paid: 100, currency: "EUR" },
        metadata: {},
      },
    });
  async function webhook(corps: string, signature: string | null = createHmac("sha256", secret).update(corps).digest("hex")) {
    const reponse = await fetch(new URL("/api/webhooks/creem", site), {
      method: "POST",
      headers: { "content-type": "application/json", ...(signature ? { "creem-signature": signature } : {}) },
      body: corps,
    });
    return { statut: reponse.status, corps: (await reponse.json().catch(() => null)) as Record<string, unknown> | null };
  }
  const acces = () => prisma.acces.findMany({ where: { user: { email: ACHETEUR } }, include: { tag: true, offre: true } });
  const dureeDuLien = async (jeton: string) => {
    const ligne = await prisma.verification.findFirst({ where: { identifier: `magic-link:${jeton}` }, select: { createdAt: true, expiresAt: true } });
    return ligne ? ligne.expiresAt.getTime() - Date.now() : null;
  };
  // Le bouton de l'e-mail mène à une page qui porte le vrai lien dans « u » (les antivirus ouvrent les liens avant l'élève)
  function lienDe(courriel: Courriel | undefined) {
    const adresse = courriel?.text.match(/https?:\/\/\S+\/connexion\/lien\?\S+/)?.[0];
    const verification = adresse && new URL(adresse).searchParams.get("u");
    return adresse && verification ? { page: adresse, verification, jeton: new URL(verification).searchParams.get("token") ?? "" } : null;
  }
  const entre = (valeur: number | null, min: number, max: number) => valeur !== null && valeur > min && valeur <= max;

  const checkout = `ch_${randomBytes(12).toString("hex")}`;
  const retour = `/connexion/bienvenue?checkout_id=${checkout}`;

  partie("Retour du paiement, avant que Creem ait prévenu la plateforme");
  const avant = await page(retour);
  verifier("la page dit que l'accès s'ouvre", avant.statut === 200 && avant.texte.includes("nous ouvrons votre accès"), avant.texte.slice(0, 300));
  verifier("elle n'annonce pas encore le paiement reçu", !avant.texte.includes("Paiement reçu"));

  partie("Faux paiements");
  const corps = paiement(checkout);
  verifier("signature fausse : refusé", (await webhook(corps, "0".repeat(64))).statut === 400);
  verifier("sans signature : refusé", (await webhook(corps, null)).statut === 400);
  verifier("aucun accès, aucun compte, aucun e-mail", !(await prisma.user.findUnique({ where: { email: ACHETEUR } })) && !recus(ACHETEUR).length);

  partie("Paiement réussi");
  const recu = await webhook(corps);
  verifier("Creem reçoit une réponse de succès", recu.statut === 200 && recu.corps?.statut === "cree" && recu.corps.emailEnvoye === true, recu);
  const ouverts = await acces();
  verifier("un accès, un seul", ouverts.length === 1, ouverts.length);
  const premier = ouverts[0];
  verifier(
    "le bon accès : groupe et offre achetés, origine achat, sans date de fin",
    premier?.tag.cle === "vendue" &&
      premier.offre?.nom === OFFRE &&
      premier.origine === "ACHAT" &&
      premier.reference === checkout &&
      !premier.fin &&
      !premier.retireLe,
    premier,
  );

  partie("E-mail d'accès");
  const [courriel, ...autres] = recus(ACHETEUR);
  verifier(
    "un e-mail, un seul",
    Boolean(courriel) && !autres.length,
    recus(ACHETEUR).map((c) => c.subject),
  );
  verifier("son objet nomme la formation", Boolean(courriel?.subject.startsWith("Accès ouvert") && courriel.subject.includes(OFFRE)), courriel?.subject);
  verifier(
    "il annonce un lien de 24 heures",
    /valable 24\s+heures/.test(courriel?.text ?? "") && /24(\s|&nbsp;)+heures/.test(courriel?.html ?? ""),
    courriel?.text.match(/.*valable.*/)?.[0],
  );
  const lien = lienDe(courriel);
  verifier("il porte un lien de connexion", Boolean(lien), courriel?.text);
  verifier(
    "le lien dure vraiment 24 heures",
    entre(await dureeDuLien(lien?.jeton ?? ""), 24 * HEURE - 5 * MINUTE, 24 * HEURE),
    await dureeDuLien(lien?.jeton ?? ""),
  );

  partie("Retour du paiement, une fois l'accès ouvert");
  const apres = await page(retour);
  verifier(
    "la page confirme le paiement et nomme la formation",
    apres.texte.includes("Paiement reçu") && apres.texte.includes(OFFRE),
    apres.texte.slice(0, 300),
  );
  verifier("elle ne montre pas l'adresse entière", !apres.html.includes(ACHETEUR));

  partie("Creem renvoie le même paiement");
  verifier("même événement : succès, sans rien refaire", (await webhook(corps)).statut === 200);
  verifier("nouvel événement du même paiement : succès, sans rien refaire", (await webhook(paiement(checkout))).statut === 200);
  verifier("toujours un accès et un e-mail", (await acces()).length === 1 && recus(ACHETEUR).length === 1, {
    acces: (await acces()).length,
    courriels: recus(ACHETEUR).length,
  });

  partie("L'acheteur entre");
  const arrivee = await page(lien?.page ?? "/connexion/lien");
  verifier("la page du lien propose de se connecter", arrivee.statut === 200 && arrivee.texte.includes("Me connecter"), arrivee.texte.slice(0, 300));
  const connexion = await fetch(lien?.verification ?? new URL("/api/auth/magic-link/verify", site), { redirect: "manual" });
  const cookie = connexion.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  verifier(
    "le lien ouvre une session",
    connexion.status === 302 && cookie.includes("session_token") && !connexion.headers.get("location")?.includes("error"),
    connexion.headers.get("location"),
  );
  const accueil = await page("/", cookie);
  verifier(
    "l'accueil montre la formation achetée, pas l'autre",
    accueil.texte.includes("Formation vendue") && !accueil.texte.includes("Formation non achetée"),
    accueil.texte.slice(0, 300),
  );
  const lecon = await page("/formations/vendue/vendue-0", cookie);
  verifier("la première leçon s'ouvre", lecon.statut === 200 && lecon.texte.includes("Texte de la leçon vendue-0"), lecon.texte.slice(0, 300));
  const fermee = await page("/formations/autre/autre-0", cookie);
  verifier("la leçon d'une formation non achetée reste fermée", !fermee.html.includes("Texte de la leçon autre-0"));
  const anonyme = await page("/formations/vendue/vendue-0");
  verifier("sans session, la leçon reste fermée", !anonyme.html.includes("Texte de la leçon vendue-0"));
  const second = await fetch(lien?.verification ?? site, { redirect: "manual" });
  verifier("le lien ne sert qu'une fois", !second.headers.getSetCookie().some((c) => /session_token=[^;]/.test(c)), second.headers.get("location"));

  partie("Lien demandé sur la page de connexion");
  // `metadata` vient du navigateur : la réclamer pour un achat ne doit pas allonger le lien
  const demande = await fetch(new URL("/api/auth/sign-in/magic-link", site), {
    method: "POST",
    headers: { "content-type": "application/json", origin: site },
    body: JSON.stringify({ email: "alix.martin@essai.test", callbackURL: "/", metadata: { achat: true, tagId: premier?.tagId, offreId: premier?.offreId } }),
  });
  await attendre("l'e-mail de connexion", async () => recus("alix.martin@essai.test").length > 0, 10_000).catch(() => null);
  const formulaire = recus("alix.martin@essai.test")[0];
  verifier("il part, et annonce 15 minutes", demande.ok && /valable 15\s+minutes/.test(formulaire?.text ?? ""), {
    statut: demande.status,
    texte: formulaire?.text,
  });
  verifier(
    "il dure vraiment 15 minutes",
    entre(await dureeDuLien(lienDe(formulaire)?.jeton ?? ""), 14 * MINUTE, 15 * MINUTE),
    await dureeDuLien(lienDe(formulaire)?.jeton ?? ""),
  );

  partie("Paiement d'un produit que la plateforme ne connaît pas");
  const inconnu = await webhook(paiement(`ch_${randomBytes(12).toString("hex")}`, { produit: "prod_inconnu", email: "autre.acheteur@essai.test" }));
  verifier("rien ne s'ouvre", inconnu.statut === 200 && !(await prisma.user.findUnique({ where: { email: "autre.acheteur@essai.test" } })), inconnu);
  verifier(
    "l'équipe est prévenue par e-mail",
    recus(CONTACT).some((c) => c.subject.includes("produit inconnu")),
    recus(CONTACT).map((c) => c.subject),
  );

  partie("API d'accès de l'automatisation");
  const ouvrir = (jeton: string) =>
    fetch(new URL("/api/v1/acces", site), {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ email: "eleve.api@essai.test", tag: "autre", reference: "essai-api", envoyerEmail: false }),
    });
  verifier("la bonne clé ouvre l'accès", (await ouvrir(cle)).status === 201);
  const refus = [];
  for (let i = 0; i < 11; i++) refus.push(await ouvrir("mauvaise-cle"));
  verifier(
    "une mauvaise clé est refusée, puis freinée au onzième essai de la minute",
    refus.slice(0, 10).every((r) => r.status === 401) && refus[10]?.status === 429 && Number(refus[10].headers.get("retry-after")) > 0,
    refus.map((r) => r.status),
  );
  verifier("la bonne clé passe toujours, sans rien ouvrir en double", (await ouvrir(cle)).status === 200);

  partie("Protections du navigateur");
  const entetes = (await fetch(new URL("/connexion", site))).headers;
  const politique = entetes.get("content-security-policy") ?? "";
  verifier(
    "les pages n'acceptent ni script, ni cadre, ni formulaire d'un autre site",
    ["script-src 'self' 'unsafe-inline' 'unsafe-eval';", "frame-src 'self';", "form-action 'self';", "frame-ancestors 'self'"].every((r) =>
      politique.includes(r),
    ),
    politique,
  );
}

// ---------- Déroulé ----------

async function principal() {
  const serveur = serveurPostgres();
  const dossier = await mkdtemp(join(tmpdir(), "essai-achat-"));
  const nomBase = `lms_essai_achat_${randomBytes(4).toString("hex")}`;
  const urlBase = new URL(serveur);
  urlBase.pathname = `/${nomBase}`;
  const [portSite, portServices] = [await portLibre(), await portLibre()];
  const site = `http://localhost:${portSite}`;
  const services = `http://127.0.0.1:${portServices}`;
  const secret = randomBytes(24).toString("hex");
  const cle = randomBytes(32).toString("hex");
  const courriels = join(dossier, "courriels");
  const env = environnement({
    DATABASE_URL: urlBase.toString(),
    BETTER_AUTH_URL: site,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTOMATION_API_KEY: cle,
    CREEM_WEBHOOK_SECRET: secret,
    // La bibliothèque de Resend écrit à cette adresse au lieu de api.resend.com
    RESEND_API_KEY: "re_essai_rien_ne_part",
    RESEND_BASE_URL: `${services}/courriel`,
    EMAIL_FROM: "Essai <formations@essai.test>",
    R2_ENDPOINT: services,
    R2_ACCESS_KEY_ID: "essai-000000000000",
    R2_SECRET_ACCESS_KEY: "essai-00000000000000000000000000000000",
    R2_BUCKET: "essai",
    MARQUE_NOM: "Essai",
    MARQUE_CONTACT: CONTACT,
    REGLAGES_LUS_A_LA_CONSTRUCTION: "1",
  });

  const administration = new PrismaClient({ adapter: new PrismaPg({ connectionString: serveur.toString() }) });
  let prisma: PrismaClient | null = null;
  try {
    await administration.$executeRawUnsafe(`CREATE DATABASE "${nomBase}"`);
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlBase.toString() }) });
    await mener("migrations", ["node_modules/prisma/build/index.js", "migrate", "deploy"], env, dossier);
    await semer(prisma);
    if (options["sans-construire"]) {
      if (!existsSync(join(RACINE, ".next/BUILD_ID"))) throw new Error("--sans-construire, mais rien n'est compilé dans .next");
    } else await mener("compilation", ["node_modules/next/dist/bin/next", "build"], env, dossier);

    lancer(
      "services",
      [
        "scripts/qa/faux-services.mjs",
        "--port",
        String(portServices),
        "--espace",
        "essai",
        "--stockage",
        join(dossier, "stockage"),
        "--courriels",
        courriels,
      ],
      env,
      dossier,
    );
    lancer("application", ["node_modules/next/dist/bin/next", "start", "-p", String(portSite), "-H", "127.0.0.1"], env, dossier);
    await attendre("le faux courriel", async () => (await fetch(`${services}/courriels`)).ok, 10_000);
    await attendre("l'application", async () => (await fetch(`http://127.0.0.1:${portSite}/api/sante`)).ok);

    await essayer(prisma, { site: `http://localhost:${portSite}`, secret, cle, courriels });
    console.log(`\n${reussis} contrôles réussis, ${echecs.length} en échec`);
    if (echecs.length) {
      process.exitCode = 1;
      const journal = readFileSync(join(dossier, "application.log"), "utf8").slice(-4000);
      console.log(`\nJournal de l'application :\n${journal}`);
    }
  } finally {
    await arreter();
    await prisma?.$disconnect();
    if (options.garder) console.log(`\nGardés : base ${nomBase}, dossier ${dossier}`);
    else {
      await administration
        .$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nomBase}" WITH (FORCE)`)
        .catch((e: unknown) => console.error("base d'essai non effacée", nomBase, e));
      await rm(dossier, { recursive: true, force: true });
    }
    await administration.$disconnect();
  }
}

principal().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
