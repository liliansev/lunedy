import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { clientPrisma } from "@/lib/organisme/clients";
import { organismeCourant } from "@/lib/organisme/contexte";

// Client Prisma de l'organisme qui sert le code en cours : chaque accès résout l'organisme (requête ou contexte posé),
// puis délègue à son client. En mode organisme unique, c'est le client de toujours, une instance par processus. Les
// méthodes sont liées au vrai client ($transaction en tableau compris).
export const prisma = new Proxy({} as PrismaClient, {
  get(_, propriete) {
    const client = clientPrisma(organismeCourant());
    const valeur = Reflect.get(client, propriete, client);
    return typeof valeur === "function" ? valeur.bind(client) : valeur;
  },
});
