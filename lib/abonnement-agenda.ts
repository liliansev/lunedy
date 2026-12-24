import "server-only";
import { randomBytes } from "node:crypto";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { urlApp } from "@/lib/organisme/contexte";

// Adresse d'abonnement à tous les lives : un jeton secret par élève, créé à la première visite de la page.
export const adresseAbonnement = cache(async (userId: string) => {
  let jeton = (await prisma.user.findUnique({ where: { id: userId }, select: { jetonAgenda: true } }))?.jetonAgenda;
  if (!jeton) {
    // Deux affichages simultanés : le premier jeton écrit gagne, l'autre est relu.
    await prisma.user.updateMany({ where: { id: userId, jetonAgenda: null }, data: { jetonAgenda: randomBytes(24).toString("base64url") } });
    jeton = (await prisma.user.findUnique({ where: { id: userId }, select: { jetonAgenda: true } }))?.jetonAgenda;
  }
  return new URL(`/api/agenda/${jeton}.ics`, urlApp()).toString();
});

// Nouvelle adresse d'abonnement : l'ancienne cesse de fonctionner (adresse partagée par erreur, agenda perdu).
export async function renouvelerAdresseAbonnement(userId: string) {
  const jeton = randomBytes(24).toString("base64url");
  await prisma.user.update({ where: { id: userId }, data: { jetonAgenda: jeton } });
  return new URL(`/api/agenda/${jeton}.ics`, urlApp()).toString();
}
