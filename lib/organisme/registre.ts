import "server-only";
import { Pool } from "pg";
import { chiffrer, dechiffrer } from "@/lib/organisme/chiffrement";

// Registre des organismes : une petite base de contrôle, REGISTRE_DATABASE_URL, qui dit pour chaque organisme sa base,
// ses hôtes, sa marque et son statut. Lu en entier en mémoire au démarrage (instrumentation.ts) puis toutes les 10
// secondes : la résolution d'un hôte reste synchrone, ce qu'exige le client Prisma de lib/db.ts. Une panne du registre
// garde la dernière lecture réussie. Sans REGISTRE_DATABASE_URL : mode organisme unique, comme avant
// (lib/organisme/contexte.ts).

export type StatutOrganisme = "EN_CREATION" | "ACTIF" | "SUSPENDU" | "MIGRATION_ECHEC" | "ARCHIVE";

import { type ServicesOrganisme, servicesSchema } from "@/lib/organisme/services";

export type { ServicesOrganisme } from "@/lib/organisme/services";

export type Organisme = {
  id: string;
  slug: string;
  nom: string;
  statut: StatutOrganisme;
  plan: string;
  // Inscrits actifs du dernier mois compté (lib/inscrits-actifs.ts), sa taille pour la répartition entre processus
  actifs: number;
  // URL de connexion à sa base, déchiffrée
  urlBase: string;
  hotes: string[];
  hotePrincipal: string;
  // Adresse de l'application pour cet organisme (liens des e-mails, Better-Auth), sans « / » final
  urlApp: string;
  // Valeurs de marque (clés de ValeursMarque, lib/marque-base.ts)
  marque: Record<string, unknown>;
  // Préfixe de ses objets dans l'espace R2, après R2_PREFIXE : `orgs/<slug>/` par défaut ; une installation existante
  // inscrite au registre garde le sien (`services.prefixeR2`, souvent vide)
  prefixeR2: string;
  // Clés de services, déchiffrées (vide pour l'organisme unique : il lit l'environnement)
  services: ServicesOrganisme;
  // Organisme construit depuis les variables d'environnement (mode organisme unique)
  unique: boolean;
};

export const modeMulti = () => Boolean(process.env.REGISTRE_DATABASE_URL?.trim());

// État partagé par globalThis : instrumentation.ts et les routes ne partagent pas toujours les mêmes instances de modules
type Etat = {
  parHote: Map<string, Organisme>;
  parId: Map<string, Organisme>;
  luLe: number | null;
  pool?: Pool;
  minuteur?: NodeJS.Timeout;
  // Dernière version chargée de lireRegistre : le minuteur, lancé une fois, lit avec elle (rechargement à chaud en
  // développement : sinon il garderait l'ancien schéma des services, qui retire les clés ajoutées depuis)
  lire?: () => Promise<number>;
};
const g = globalThis as unknown as { __registreOrganismes?: Etat };
const etat: Etat = (g.__registreOrganismes ??= { parHote: new Map(), parId: new Map(), luLe: null });

import { normaliserHote } from "@/lib/organisme/hotes";
import { annoncerOrganismes } from "@/lib/organisme/repartition";

export { normaliserHote };

const estLocal = (hote: string) => hote === "localhost" || hote.endsWith(".localhost");
export const urlDe = (hote: string) => (estLocal(hote) ? `http://${hote}:${process.env.PORT_PUBLIC ?? process.env.PORT ?? "3000"}` : `https://${hote}`);

function pool() {
  etat.pool ??= new Pool({ connectionString: process.env.REGISTRE_DATABASE_URL, max: 2, idleTimeoutMillis: 30_000 });
  return etat.pool;
}

type Ligne = {
  id: string;
  slug: string;
  nom: string;
  statut: StatutOrganisme;
  plan: string;
  actifs: number;
  url_base: string;
  marque: Record<string, unknown> | null;
  config: string | null;
  hotes: { hote: string; principal: boolean }[] | null;
};

export async function lireRegistre() {
  const { rows } = await pool().query<Ligne>(`
    select o.id, o.slug, o.nom, o.statut, o.plan, o.actifs, o.url_base, o.marque, o.config,
           coalesce(json_agg(json_build_object('hote', h.hote, 'principal', h.principal)) filter (where h.hote is not null), '[]') as hotes
    from organisme o left join organisme_hote h on h.organisme_id = o.id
    group by o.id`);
  const parHote = new Map<string, Organisme>();
  const parId = new Map<string, Organisme>();
  for (const l of rows) {
    const hotes = (l.hotes ?? []).map((h) => ({ ...h, hote: normaliserHote(h.hote) }));
    const principal = hotes.find((h) => h.principal)?.hote ?? hotes[0]?.hote;
    if (!principal) {
      console.error(`[registre] organisme ${l.slug} sans hôte : ignoré`);
      continue;
    }
    let urlBase: string;
    let services: ServicesOrganisme;
    try {
      urlBase = dechiffrer(l.url_base);
      services = l.config ? servicesSchema.parse(JSON.parse(dechiffrer(l.config))) : {};
    } catch (erreur) {
      // Dernière lecture réussie gardée : une ligne abîmée ne fait pas disparaître un organisme en service
      const ancien = etat.parId.get(l.id);
      console.error(`[registre] base ou services de ${l.slug} illisibles : ${ancien ? "dernière lecture gardée" : "ignoré"}`, erreur);
      if (ancien) {
        parId.set(ancien.id, ancien);
        for (const h of ancien.hotes) parHote.set(h, ancien);
      }
      continue;
    }
    const org: Organisme = {
      id: l.id,
      slug: l.slug,
      nom: l.nom,
      statut: l.statut,
      plan: l.plan,
      actifs: l.actifs,
      urlBase,
      hotes: hotes.map((h) => h.hote),
      hotePrincipal: principal,
      urlApp: urlDe(principal),
      marque: l.marque ?? {},
      prefixeR2: services.prefixeR2 ?? `orgs/${l.slug}/`,
      services,
      unique: false,
    };
    parId.set(org.id, org);
    for (const h of org.hotes) parHote.set(h, org);
  }
  etat.parHote = parHote;
  etat.parId = parId;
  etat.luLe = Date.now();
  await annoncerOrganismes([...parId.values()].map(({ id, hotes, actifs }) => ({ id, hotes, actifs })));
  return parId.size;
}

etat.lire = lireRegistre;

// Au démarrage du serveur (instrumentation.ts) : première lecture attendue, puis relecture toutes les 10 s
export async function demarrerRegistre() {
  if (!modeMulti() || etat.minuteur) return;
  const n = await lireRegistre();
  console.log(`[registre] ${n} organisme${n > 1 ? "s" : ""} chargé${n > 1 ? "s" : ""}`);
  let enPanne = false;
  etat.minuteur = setInterval(() => {
    (etat.lire ?? lireRegistre)()
      .then(() => {
        if (enPanne) console.log("[registre] relu de nouveau");
        enPanne = false;
      })
      .catch((erreur) => {
        if (!enPanne) console.error("[registre] relecture impossible, dernière lecture gardée", erreur);
        enPanne = true;
      });
  }, 10_000);
  etat.minuteur.unref();
}

export const registreCharge = () => etat.luLe !== null;
export const organismeParHote = (hote: string) => etat.parHote.get(normaliserHote(hote)) ?? null;
export const organismeParId = (id: string) => etat.parId.get(id) ?? null;
export const organismesActifs = () => [...etat.parId.values()].filter((o) => o.statut === "ACTIF");

// Organisme dont le compte Stripe relié par Connect est `compte` (webhook Connect)
export const organismeParCompteStripe = (compte: string) => [...etat.parId.values()].find((o) => o.services.stripe?.compte === compte) ?? null;

// Inscrits actifs de l'organisme courant (lib/inscrits-actifs.ts), écrits au registre s'ils ont changé : total de la
// plateforme (scripts/orgs/offre.ts) et taille pour la répartition. Sans registre, rien à écrire.
export async function ecrireActifs(organismeId: string, actifs: number) {
  if (!modeMulti()) return;
  await pool().query("update organisme set actifs = $1 where id = $2 and actifs <> $1", [actifs, organismeId]);
}

// Écrit des services d'un organisme (fusion clé par clé, `null` retire), sous verrou de ligne, puis relit le registre
// pour que la requête suivante les voie. Sert à relier un compte Stripe depuis /admin/reglages.
export async function ecrireServices(organismeId: string, modifications: Partial<Record<keyof ServicesOrganisme, unknown>>) {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ config: string | null }>("select config from organisme where id = $1 for update", [organismeId]);
    if (!rows[0]) throw new Error(`[registre] organisme ${organismeId} inconnu`);
    const services: Record<string, unknown> = rows[0].config ? JSON.parse(dechiffrer(rows[0].config)) : {};
    for (const [cle, valeur] of Object.entries(modifications)) {
      if (valeur === null) delete services[cle];
      else services[cle] = valeur;
    }
    servicesSchema.parse(services);
    await client.query("update organisme set config = $1, modifie_le = now() where id = $2", [chiffrer(JSON.stringify(services)), organismeId]);
    await client.query("commit");
  } catch (erreur) {
    await client.query("rollback").catch(() => {});
    throw erreur;
  } finally {
    client.release();
  }
  await lireRegistre();
}
