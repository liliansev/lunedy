// Outils partagés des scripts d'organismes : registre, migrations, conditions d'activation. Lancés par tsx avec
// --conditions=react-server (lib/organisme/chiffrement.ts est server-only). Rien n'est jamais affiché des URL de base
// ni des clés.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { chiffrer, dechiffrer } from "../../lib/organisme/chiffrement";
import { servicesSchema } from "../../lib/organisme/services";

export const STATUTS = ["EN_CREATION", "ACTIF", "SUSPENDU", "MIGRATION_ECHEC", "ARCHIVE"] as const;
export type Statut = (typeof STATUTS)[number];

export type LigneOrganisme = {
  id: string;
  slug: string;
  nom: string;
  statut: Statut;
  urlBase: string;
  marque: Record<string, unknown>;
  services: Record<string, unknown>;
  hotes: string[];
};

export async function avecRegistre<T>(travail: (registre: Client) => Promise<T>): Promise<T> {
  if (!process.env.REGISTRE_DATABASE_URL?.trim()) throw new Error("REGISTRE_DATABASE_URL absente");
  const registre = new Client({ connectionString: process.env.REGISTRE_DATABASE_URL });
  await registre.connect();
  try {
    // Schéma du registre, idempotent
    await registre.query(readFileSync(join(process.cwd(), "scripts/orgs/registre.sql"), "utf8"));
    return await travail(registre);
  } finally {
    await registre.end();
  }
}

export async function lireOrganismes(registre: Client, slug?: string): Promise<LigneOrganisme[]> {
  const { rows } = await registre.query<{
    id: string;
    slug: string;
    nom: string;
    statut: Statut;
    url_base: string;
    marque: Record<string, unknown> | null;
    config: string | null;
    hotes: string[] | null;
  }>(
    `select o.id, o.slug, o.nom, o.statut, o.url_base, o.marque, o.config,
            array_remove(array_agg(h.hote order by h.principal desc, h.hote), null) as hotes
     from organisme o left join organisme_hote h on h.organisme_id = o.id
     where $1::text is null or o.slug = $1
     group by o.id order by o.cree_le`,
    [slug ?? null],
  );
  return rows.map((l) => ({
    id: l.id,
    slug: l.slug,
    nom: l.nom,
    statut: l.statut,
    urlBase: dechiffrer(l.url_base),
    marque: l.marque ?? {},
    services: l.config ? (JSON.parse(dechiffrer(l.config)) as Record<string, unknown>) : {},
    hotes: l.hotes ?? [],
  }));
}

// Écrit (ou met à jour) un organisme et ses hôtes, en une transaction ; le premier hôte est le principal.
export async function ecrireOrganisme(
  registre: Client,
  o: {
    id: string;
    slug: string;
    nom: string;
    statut: Statut;
    urlBase: string;
    marque: Record<string, unknown>;
    services: Record<string, unknown>;
    hotes: string[];
  },
) {
  // Services validés en strict (clé mal tapée refusée) : un JSON invalide rendrait l'organisme illisible au registre
  const verifies = servicesSchema.strict().safeParse(o.services);
  if (!verifies.success)
    throw new Error(`services invalides : ${verifies.error.issues.map((i) => `${i.path.join(".") || "racine"} (${i.message})`).join(" ; ")}`);
  // Deux organismes sur la même base, ce serait une seule base partagée : refusé (les URL sont chiffrées à IV aléatoire,
  // la comparaison se fait en clair, sur l'hôte, le port et le nom de base)
  const empreinteBase = (url: string) => {
    const u = new URL(url);
    return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
  };
  for (const autre of await lireOrganismes(registre)) {
    if (autre.slug !== o.slug && empreinteBase(autre.urlBase) === empreinteBase(o.urlBase)) throw new Error(`cette base sert déjà l'organisme ${autre.slug}`);
  }
  await registre.query("begin");
  try {
    const { rows } = await registre.query<{ id: string }>(
      `insert into organisme (id, slug, nom, statut, url_base, marque, config) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (slug) do update set nom = excluded.nom, statut = excluded.statut, url_base = excluded.url_base,
         marque = excluded.marque, config = excluded.config, modifie_le = now()
       returning id`,
      [o.id, o.slug, o.nom, o.statut, chiffrer(o.urlBase), JSON.stringify(o.marque), chiffrer(JSON.stringify(o.services))],
    );
    const id = rows[0].id;
    // Un hôte déjà pris par un autre organisme : refus (clé primaire), jamais de vol d'hôte
    const { rows: pris } = await registre.query<{ hote: string }>("select hote from organisme_hote where hote = any($1) and organisme_id <> $2", [o.hotes, id]);
    if (pris.length) throw new Error(`hôte déjà pris par un autre organisme : ${pris.map((p) => p.hote).join(", ")}`);
    await registre.query("delete from organisme_hote where organisme_id = $1", [id]);
    for (const [i, hote] of o.hotes.entries())
      await registre.query("insert into organisme_hote (hote, organisme_id, principal) values ($1, $2, $3)", [hote, id, i === 0]);
    await registre.query("commit");
    return id;
  } catch (erreur) {
    await registre.query("rollback").catch(() => {});
    throw erreur;
  }
}

// Écrit le statut ; avec `attendu`, seulement si le statut n'a pas bougé depuis sa lecture (un administrateur peut avoir
// suspendu l'organisme pendant une migration de plusieurs minutes). Rend vrai si l'écriture a eu lieu.
export async function ecrireStatut(registre: Client, id: string, statut: Statut, attendu?: Statut) {
  const { rowCount } = attendu
    ? await registre.query("update organisme set statut = $1, modifie_le = now() where id = $2 and statut = $3", [statut, id, attendu])
    : await registre.query("update organisme set statut = $1, modifie_le = now() where id = $2", [statut, id]);
  return Boolean(rowCount);
}

// JSON passé par l'environnement (SERVICES_JSON, MARQUE_JSON) : une erreur de syntaxe ne cite jamais l'entrée (une clé
// y figure souvent)
export function jsonEnv(nom: string): Record<string, unknown> {
  const brut = process.env[nom];
  if (!brut?.trim()) return {};
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    throw new Error(`${nom} n'est pas un JSON valide`);
  }
  if (!valeur || typeof valeur !== "object" || Array.isArray(valeur)) throw new Error(`${nom} doit être un objet JSON`);
  return valeur as Record<string, unknown>;
}

// Ce qui manque pour qu'un organisme passe ACTIF.
export function manquesActivation(o: Pick<LigneOrganisme, "services" | "marque" | "hotes">): string[] {
  const manques: string[] = [];
  const resend = o.services.resend as { cle?: string; expediteur?: string } | undefined;
  if (!resend?.cle || !resend.expediteur) manques.push("envoi d'e-mails non branché (services.resend : clé Resend et expéditeur de son domaine)");
  if (typeof o.marque.MARQUE_CONTACT !== "string" || !o.marque.MARQUE_CONTACT.includes("@"))
    manques.push("adresse de contact absente de la marque (MARQUE_CONTACT)");
  if (!o.hotes.length) manques.push("aucun hôte");
  return manques;
}

// Script lancé depuis le Mac par un tunnel : ORGS_TUNNELS="hôte:port=localhost:5434,…" fait passer les connexions des
// scripts (migrations) par le tunnel, l'URL gardée au registre restant celle que voit le serveur de l'application
export function urlPourScript(url: string) {
  const u = new URL(url);
  for (const regle of (process.env.ORGS_TUNNELS ?? "").split(",").filter(Boolean)) {
    const [de, vers] = regle.split("=");
    if (`${u.hostname}:${u.port || "5432"}` !== de?.trim()) continue;
    const [hote, port] = (vers ?? "").trim().split(":");
    u.hostname = hote;
    u.port = port || "5432";
    return u.toString();
  }
  return url;
}

// prisma migrate deploy sur une base : DATABASE_URL passée au processus enfant seulement (prisma.config.ts ne la
// remplace pas par celle de .env.local). Rend la fin de la sortie, sans URL.
export function migrerBase(urlBase: string): Promise<{ ok: boolean; sortie: string }> {
  const url = urlPourScript(urlBase);
  return new Promise((resoudre) => {
    const enfant = spawn("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let sortie = "";
    const lire = (morceau: Buffer) => (sortie = (sortie + morceau.toString()).slice(-4000));
    enfant.stdout.on("data", lire);
    enfant.stderr.on("data", lire);
    enfant.on("error", (e) => resoudre({ ok: false, sortie: String(e) }));
    enfant.on("close", (code) => resoudre({ ok: code === 0, sortie: sortie.replaceAll(url, "<base>").replaceAll(urlBase, "<base>") }));
  });
}

export const SLUG = /^[a-z][a-z0-9-]{1,40}$/;
export const hotesDe = (brut: string) =>
  brut
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
