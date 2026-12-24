import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { env } from "@/lib/env";
import { modeMulti, normaliserHote, type Organisme, organismeParHote, organismeParId, urlDe } from "@/lib/organisme/registre";

// Organisme qui sert le code en cours, sans await : 1. le contexte posé par avecOrganisme (tâches de fond, scripts, et
// tout code qui le pose explicitement) ; 2. sinon l'hôte de la requête, lu dans le stockage de requête de Next
// (`workUnitAsyncStorage`, API interne de Next, partagée par globalThis) : pages, generateMetadata, actions serveur,
// routes API, after ; 3. sinon une erreur : jamais de base par défaut en mode multi-organismes. Dans une fonction "use
// cache", il n'y a pas de requête : l'identifiant de l'organisme doit être passé en argument (il entre dans la clé du
// cache). En mode organisme unique (sans registre), l'organisme est construit depuis l'environnement, comme avant.

export class OrganismeNonResolu extends Error {
  constructor(raison: string) {
    super(`[organisme] organisme non résolu : ${raison}`);
    this.name = "OrganismeNonResolu";
  }
}

const g = globalThis as unknown as { __contexteOrganisme?: AsyncLocalStorage<Organisme>; __organismeUnique?: Organisme };
const contexte = (g.__contexteOrganisme ??= new AsyncLocalStorage<Organisme>());

export const avecOrganisme = <T>(org: Organisme, fn: () => T): T => contexte.run(org, fn);

// Pour une fonction "use cache" : elle reçoit l'identifiant de l'organisme en argument (il entre dans la clé du cache)
// et pose ce contexte avant toute lecture de la base. Un identifiant inconnu lève, même en mode organisme unique.
export function avecOrganismeId<T>(id: string, fn: () => T): T {
  const org = modeMulti() ? organismeParId(id) : organismeUnique();
  if (!org || org.id !== id) throw new OrganismeNonResolu(`identifiant inconnu ${id}`);
  return contexte.run(org, fn);
}

// Identifiant de l'organisme courant, pour les clés de cache et les étiquettes (updateTag)
export const idOrganisme = () => organismeCourant().id;

export function organismeUnique(): Organisme {
  if (g.__organismeUnique) return g.__organismeUnique;
  const url = env.BETTER_AUTH_URL ? new URL(env.BETTER_AUTH_URL) : null;
  const hote = url ? normaliserHote(url.host) : "localhost";
  g.__organismeUnique = {
    id: "unique",
    slug: "unique",
    nom: process.env.MARQUE_NOM?.trim() || "Organisme",
    statut: "ACTIF",
    plan: "unique",
    actifs: 0,
    urlBase: env.DATABASE_URL,
    hotes: [hote],
    hotePrincipal: hote,
    urlApp: url ? url.origin : "http://localhost:3000",
    marque: {},
    prefixeR2: "",
    services: {},
    unique: true,
  };
  return g.__organismeUnique;
}

// Hôte de la requête en cours, ou null hors requête (tâche, "use cache", construction)
export function hoteDeLaRequete(): string | null {
  const store = workUnitAsyncStorage.getStore();
  if (!store) return null;
  if (store.type === "request" || store.type === "prerender-runtime" || store.type === "private-cache") return store.headers.get("host");
  return null;
}

export function organismeCourant(): Organisme {
  if (!modeMulti()) return organismeUnique();
  const pose = contexte.getStore();
  if (pose) return pose;
  const hote = hoteDeLaRequete();
  if (!hote) throw new OrganismeNonResolu(`hors requête (${workUnitAsyncStorage.getStore()?.type ?? "aucun contexte"})`);
  const org = organismeParHote(hote);
  if (!org) throw new OrganismeNonResolu(`hôte inconnu ${normaliserHote(hote)}`);
  // Une requête ne sert qu'un organisme actif ; un script de création pose le sien par avecOrganisme
  if (org.statut !== "ACTIF") throw new OrganismeNonResolu(`organisme ${org.slug} ${org.statut}`);
  return org;
}

// Même chose sans lever : null si rien n'est résolu
export function organismeOuNull(): Organisme | null {
  try {
    return organismeCourant();
  } catch (erreur) {
    if (erreur instanceof OrganismeNonResolu) return null;
    throw erreur;
  }
}

// Adresse publique de l'application pour l'organisme courant (liens absolus des e-mails, redirections), sans « / » final.
// Derrière le proxy, l'adresse de la requête est interne : on part toujours de celle-ci.
export const urlApp = () => organismeCourant().urlApp;

// Origine d'une requête du navigateur (en-tête Origin) acceptée pour l'organisme courant : son adresse, ou l'un de ses hôtes
export function origineAutorisee(origine: string | null) {
  if (!origine) return false;
  const org = organismeCourant();
  return origine === org.urlApp || (!org.unique && org.hotes.some((h) => urlDe(h) === origine));
}
