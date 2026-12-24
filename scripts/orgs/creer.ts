// Crée un organisme de bout en bout : rôle et base Postgres, inscription au registre (EN_CREATION), migrations, premier
// administrateur, puis activation si rien ne manque. PG_ADMIN_URL=postgresql://<rôle CREATEDB
// CREATEROLE>@hôte:port/postgres \ REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… \
// MARQUE_JSON='{"MARQUE_CONTACT":"contact@organisme.fr","MARQUE_ACCENT":"#2f6fed"}' \
// SERVICES_JSON='{"resend":{"cle":"re_…","expediteur":"Organisme <formation@organisme.fr>"}}' \ pnpm exec tsx
// --conditions=react-server scripts/orgs/creer.ts \ --slug demo --nom "Organisme démo" --hotes demo.exemple.fr
// --admin-email admin@organisme.fr [--admin-nom "…"] \ [--hote-base nom-du-conteneur:5432] [--plan formation|qualiopi] Valeurs
// secrètes par l'environnement seulement (la ligne de commande se lit dans la liste des processus) ; rien n'est affiché
// des mots de passe ni des clés. `--hote-base` : hôte et port de Postgres vus par le serveur de l'application, quand
// ils diffèrent de ceux de PG_ADMIN_URL (tunnel SSH, réseau Docker). Relançable tant que l'organisme est EN_CREATION
// (mot de passe de son rôle renouvelé, base et administrateur gardés) ; refusé ensuite. Activation refusée sans envoi
// d'e-mails branché ni adresse de contact : l'organisme reste EN_CREATION (503), la raison est dite, et
// `scripts/orgs/statut.ts --statut ACTIF` l'active une fois les manques comblés.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { Client } from "pg";
import { estOffreHebergee } from "../../lib/organisme/offre-hebergee";
import { avecRegistre, ecrireOrganisme, ecrireStatut, hotesDe, jsonEnv, lireOrganismes, manquesActivation, migrerBase, SLUG } from "./commun";

const { values: v } = parseArgs({
  options: {
    slug: { type: "string" },
    nom: { type: "string" },
    hotes: { type: "string" },
    "admin-email": { type: "string" },
    "admin-nom": { type: "string" },
    "hote-base": { type: "string" },
    plan: { type: "string", default: "qualiopi" },
  },
});

function exiger<T>(valeur: T | undefined, nom: string): T {
  if (valeur === undefined || valeur === "") throw new Error(`${nom} est obligatoire`);
  return valeur;
}

const slug = exiger(v.slug, "--slug");
const nom = exiger(v.nom, "--nom").trim();
const hotes = hotesDe(exiger(v.hotes, "--hotes"));
const adminEmail = exiger(v["admin-email"], "--admin-email").trim().toLowerCase();
const adminNom = v["admin-nom"]?.trim() || adminEmail.split("@")[0];
if (!SLUG.test(slug)) throw new Error("--slug : minuscules, chiffres et tirets, 2 à 41 caractères, commençant par une lettre");
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) throw new Error("--admin-email invalide");
if (!hotes.length) throw new Error("--hotes : au moins un hôte");
if (!estOffreHebergee(v.plan)) throw new Error("--plan : formation ou qualiopi");
const adminUrl = new URL(exiger(process.env.PG_ADMIN_URL, "PG_ADMIN_URL"));
const marqueEntree = jsonEnv("MARQUE_JSON");
const servicesEntree = jsonEnv("SERVICES_JSON");

// Nom de base et de rôle : lms_org_<slug>, tirets en soulignés (identifiants Postgres sans guillemets)
const nomBase = `lms_org_${slug.replaceAll("-", "_")}`;

function urlVers(hote: string, port: string, motDePasse: string) {
  const u = new URL(adminUrl.toString());
  u.username = nomBase;
  u.password = motDePasse;
  u.hostname = hote;
  u.port = port;
  u.pathname = `/${nomBase}`;
  return u.toString();
}

function servicesDe(existants: Record<string, unknown>) {
  const services = { ...existants };
  for (const [cle, valeur] of Object.entries(servicesEntree)) {
    if (valeur === null) delete services[cle];
    else if (cle === "automatisation") {
      const brute = (valeur as { cle?: string }).cle;
      if (!brute || brute.length < 32) throw new Error("automatisation.cle : 32 caractères au moins");
      services.automatisation = { empreinte: createHash("sha256").update(brute).digest("hex") };
    } else services[cle] = valeur;
  }
  return services;
}

async function preparerBase(motDePasse: string) {
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const role = await admin.query("select 1 from pg_roles where rolname = $1", [nomBase]);
    // Mot de passe en littéral (pas de paramètre dans CREATE ROLE) : tiré au hasard en base64url, sans guillemet
    if (role.rowCount) await admin.query(`alter role ${nomBase} with login password '${motDePasse}'`);
    else await admin.query(`create role ${nomBase} with login password '${motDePasse}'`);
    const base = await admin.query("select 1 from pg_database where datname = $1", [nomBase]);
    if (!base.rowCount) await admin.query(`create database ${nomBase} owner ${nomBase}`);
    // Seul son rôle se connecte à sa base
    await admin.query(`revoke connect on database ${nomBase} from public`);
    await admin.query(`grant connect on database ${nomBase} to ${nomBase}`);
    return { cree: !base.rowCount };
  } finally {
    await admin.end();
  }
}

async function premierAdmin(url: string) {
  const base = new Client({ connectionString: url });
  await base.connect();
  try {
    await base.query(
      `insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") values ($1, $2, $3, true, 'ADMIN', now(), now())
       on conflict (email) do update set role = 'ADMIN', "updatedAt" = now()`,
      [randomUUID(), adminNom, adminEmail],
    );
  } finally {
    await base.end();
  }
}

async function main() {
  await avecRegistre(async (registre) => {
    const [existant] = await lireOrganismes(registre, slug);
    if (existant && existant.statut !== "EN_CREATION") throw new Error(`${slug} existe déjà (${existant.statut}) : création refusée`);
    const motDePasse = randomBytes(24).toString("base64url");
    const { cree } = await preparerBase(motDePasse);
    console.log(`[créer] ${slug} : base ${nomBase} ${cree ? "créée" : "reprise"}, mot de passe du rôle ${cree ? "posé" : "renouvelé"}`);
    const [hoteApp, portApp] = (v["hote-base"] ?? `${adminUrl.hostname}:${adminUrl.port || "5432"}`).split(":");
    const urlScript = urlVers(adminUrl.hostname, adminUrl.port || "5432", motDePasse);
    const urlApplication = urlVers(hoteApp, portApp || "5432", motDePasse);
    const marque = { ...(existant?.marque ?? {}), MARQUE_NOM: nom, ...marqueEntree };
    const services = servicesDe(existant?.services ?? {});
    const id = await ecrireOrganisme(registre, {
      id: existant?.id ?? randomUUID(),
      slug,
      nom,
      statut: "EN_CREATION",
      urlBase: urlApplication,
      marque,
      services,
      hotes,
    });
    await registre.query("update organisme set plan = $1 where id = $2", [v.plan, id]);
    console.log(`[créer] ${slug} : inscrit au registre (EN_CREATION) : ${hotes.join(", ")}`);
    const migration = await migrerBase(urlScript);
    if (!migration.ok) {
      console.error(migration.sortie.trim().split("\n").slice(-15).join("\n"));
      throw new Error(`${slug} : migrations en échec, organisme laissé EN_CREATION (relancer ce script)`);
    }
    console.log(`[créer] ${slug} : migrations appliquées`);
    await premierAdmin(urlScript);
    console.log(`[créer] ${slug} : administrateur ${adminEmail}`);
    const manques = manquesActivation({ services, marque, hotes });
    if (manques.length) {
      console.warn(`[créer] ${slug} reste EN_CREATION (le site répond 503) :\n  - ${manques.join("\n  - ")}`);
      return;
    }
    if (!(await ecrireStatut(registre, id, "ACTIF", "EN_CREATION"))) throw new Error(`${slug} a changé de statut pendant la création : rien activé`);
    console.log(`[créer] ${slug} : ACTIF, ouvert dans les 10 s sur https://${hotes[0]}`);
  });
}

main().catch((erreur) => {
  console.error("[créer] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
