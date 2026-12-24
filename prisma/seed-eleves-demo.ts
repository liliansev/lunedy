// 130 élèves fictifs (adresses en @exemple.invalid) pour tester la liste admin : recherche, filtres, pagination.
// Base de développement uniquement : refuse toute autre base. Relancer remplace les élèves fictifs précédents.
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL ?? "";
if (!/\/(lms_dev|lms_qualiopi|lunedy_demo)(\?|$)/.test(url)) {
  console.error("seed-eleves-demo refuse de tourner hors des bases lms_dev, lms_qualiopi et lunedy_demo.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const PRENOMS = [
  "Camille",
  "Thomas",
  "Inès",
  "Julien",
  "Sarah",
  "Mehdi",
  "Claire",
  "Antoine",
  "Léa",
  "Hugo",
  "Manon",
  "Yanis",
  "Chloé",
  "Nicolas",
  "Aïcha",
  "Romain",
  "Zoé",
  "Karim",
  "Élodie",
  "Bastien",
];
const NOMS = [
  "Martin",
  "Garnier",
  "Bouaziz",
  "Roux",
  "Lemoine",
  "Haddad",
  "Fontaine",
  "Petit",
  "Moreau",
  "Lefèvre",
  "Girard",
  "Benali",
  "Faure",
  "Mercier",
  "Diallo",
  "Blanc",
];
const JOUR = 86_400_000;

function sansAccent(texte: string) {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

async function main() {
  const [presentiel, distance, club] = await Promise.all(
    (
      [
        { cle: "demo-presentiel", nom: "Parcours présentiel", couleur: "VIOLET" },
        { cle: "demo-distance", nom: "Parcours à distance", couleur: "ORANGE" },
        { cle: "demo-club", nom: "Club des anciens", couleur: "SARCELLE" },
      ] as const
    ).map((t) => prisma.tag.upsert({ where: { cle: t.cle }, update: {}, create: t })),
  );

  const supprimes = await prisma.user.deleteMany({ where: { email: { endsWith: "@exemple.invalid" } } });
  const maintenant = Date.now();

  for (let i = 0; i < 130; i++) {
    const prenom = PRENOMS[i % PRENOMS.length];
    const nom = NOMS[(i * 7) % NOMS.length];
    const cree = new Date(maintenant - (130 - i) * 2.5 * JOUR);
    const acces: { tagId: string; origine: "ACHAT" | "MANUEL"; fin?: Date; retireLe?: Date; reference: string }[] = [];
    acces.push({ tagId: (i % 3 === 0 ? distance : presentiel).id, origine: i % 4 === 0 ? "ACHAT" : "MANUEL", reference: `demo-${i}-f` });
    if (i % 5 === 0) acces.push({ tagId: club.id, origine: "ACHAT", reference: `demo-${i}-lab`, fin: new Date(maintenant + ((i % 3) + 1) * 9 * JOUR) });
    if (i % 11 === 0) acces[0] = { ...acces[0], retireLe: new Date(maintenant - 10 * JOUR) };
    if (i % 13 === 0) acces.push({ tagId: club.id, origine: "MANUEL", reference: `demo-${i}-lab-fini`, fin: new Date(maintenant - 20 * JOUR) });

    await prisma.user.create({
      data: {
        id: randomUUID(),
        name: `${prenom} ${nom}`,
        email: `${sansAccent(prenom)}.${sansAccent(nom)}.${i}@exemple.invalid`,
        emailVerified: i % 6 !== 0,
        createdAt: cree,
        acces: { create: acces.map((a) => ({ ...a, debut: cree })) },
      },
    });
  }
  console.info(`${supprimes.count} élèves fictifs supprimés, 130 créés.`);
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
