import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { construireMarque, CLES_MARQUE, type ValeursMarque } from "../lib/marque-base";

config({ path: ".env.local" });

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const marque = construireMarque(Object.fromEntries(CLES_MARQUE.map((cle) => [cle, process.env[cle]])) as ValeursMarque);

// Compte administrateur : adresse donnée par ADMIN_EMAIL, qui recevra le lien de connexion. Élève de test : adresse
// fictive (.invalid), à laquelle aucun e-mail ne part.
const ADMIN = z.email("ADMIN_EMAIL : donnez l'adresse du premier administrateur").parse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
const ELEVE_TEST = { email: "eleve@demo.invalid", name: "Élève Test" };

async function main() {
  // Groupe d'accès de l'abonnement mensuel, attendu par le webhook Stripe (FONCTION_LAB)
  if (marque.lab) await prisma.tag.upsert({ where: { cle: "lab" }, update: {}, create: { cle: "lab", nom: "Le Lab", couleur: "SARCELLE" } });
  await prisma.user.upsert({
    where: { email: ADMIN },
    update: { role: "ADMIN" },
    create: { id: randomUUID(), email: ADMIN, name: process.env.ADMIN_NOM?.trim() || "Administration", role: "ADMIN", emailVerified: true },
  });
  await prisma.user.upsert({
    where: { email: ELEVE_TEST.email },
    update: {},
    create: { id: randomUUID(), ...ELEVE_TEST, role: "ELEVE" },
  });
  console.info("Seed : 1 administrateur, 1 élève de test.");
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
