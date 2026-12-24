import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { poolOrganisme } from "@/lib/organisme/connexions";
import type { Organisme } from "@/lib/organisme/registre";

// Un client Prisma par organisme (sa base), gardé en mémoire (environ 10 Mo). Le recréer coûte cher : la limite
// ORGANISMES_EN_MEMOIRE se règle au-dessus du nombre d'organismes servis, elle n'est qu'un garde-fou. Le moins récemment
// servi est fermé 60 s après son éviction (les requêtes en cours finissent). Les connexions, elles, ont un plafond commun
// à tous (lib/organisme/connexions.ts). L'organisme unique garde le client de toujours (une instance par processus, y
// compris entre deux rechargements en développement).

const maxClients = () => Number(env.ORGANISMES_EN_MEMOIRE) || 100;
type Entree = { client: PrismaClient; urlBase: string };
const g = globalThis as unknown as { prisma?: PrismaClient; __clientsOrganismes?: Map<string, Entree> };
const clients = (g.__clientsOrganismes ??= new Map());

const creer = (url: string) => new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
// disposeExternalPool : fermer le client ferme aussi ses connexions
const creerPourOrganisme = (url: string) => new PrismaClient({ adapter: new PrismaPg(poolOrganisme(url), { disposeExternalPool: true }) });

export function clientPrisma(org: Organisme): PrismaClient {
  if (org.unique) {
    if (!g.prisma) g.prisma = creer(org.urlBase);
    return g.prisma;
  }
  const deja = clients.get(org.id);
  // Base déplacée (URL changée au registre) : nouveau client, l'ancien fermé plus tard
  if (deja && deja.urlBase === org.urlBase) {
    clients.delete(org.id);
    clients.set(org.id, deja);
    return deja.client;
  }
  if (deja) fermerPlusTard(deja.client);
  const entree = { client: creerPourOrganisme(org.urlBase), urlBase: org.urlBase };
  clients.set(org.id, entree);
  while (clients.size > maxClients()) {
    const [plusAncien, e] = clients.entries().next().value as [string, Entree];
    clients.delete(plusAncien);
    fermerPlusTard(e.client);
  }
  return entree.client;
}

function fermerPlusTard(client: PrismaClient) {
  setTimeout(() => client.$disconnect().catch((erreur) => console.error("[organisme] client non fermé", erreur)), 60_000).unref();
}
