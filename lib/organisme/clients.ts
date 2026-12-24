import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { Organisme } from "@/lib/organisme/registre";

// Un client Prisma par organisme (sa base), gardé en mémoire : au plus 20 bases ouvertes, 3 connexions chacune. Le
// moins récemment servi est fermé 60 s après son éviction (les requêtes en cours finissent). L'organisme unique garde le
// client de toujours (une instance par processus, y compris entre deux rechargements en développement).

const MAX_CLIENTS = 20;
type Entree = { client: PrismaClient; urlBase: string };
const g = globalThis as unknown as { prisma?: PrismaClient; __clientsOrganismes?: Map<string, Entree> };
const clients = (g.__clientsOrganismes ??= new Map());

const creer = (url: string, max?: number) =>
  new PrismaClient({ adapter: new PrismaPg(max ? { connectionString: url, max, idleTimeoutMillis: 30_000 } : { connectionString: url }) });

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
  const entree = { client: creer(org.urlBase, 3), urlBase: org.urlBase };
  clients.set(org.id, entree);
  while (clients.size > MAX_CLIENTS) {
    const [plusAncien, e] = clients.entries().next().value as [string, Entree];
    clients.delete(plusAncien);
    fermerPlusTard(e.client);
  }
  return entree.client;
}

function fermerPlusTard(client: PrismaClient) {
  setTimeout(() => client.$disconnect().catch((erreur) => console.error("[organisme] client non fermé", erreur)), 60_000).unref();
}
