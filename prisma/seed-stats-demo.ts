// Activité fictive des élèves de démonstration (@exemple.invalid) pour voir les statistiques de l'admin :
// présences sur 90 jours, leçons terminées sur la formation « demonstration », quelques activités journalisées.
// Base de développement uniquement : refuse toute autre base. Relancer remplace les données fictives précédentes.
// Lancer d'abord seed-demo.ts et seed-eleves-demo.ts.
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL ?? "";
if (!/\/(lms_dev|lms_qualiopi|lunedy_demo)(\?|$)/.test(url)) {
  console.error("seed-stats-demo refuse de tourner hors des bases lms_dev, lms_qualiopi et lunedy_demo.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const JOUR = 86_400_000;

// Générateur pseudo-aléatoire déterministe : relancer donne les mêmes courbes.
let graine = 42;
const hasard = () => {
  graine = (graine * 1_103_515_245 + 12_345) % 2 ** 31;
  return graine / 2 ** 31;
};

async function main() {
  const eleves = await prisma.user.findMany({ where: { email: { endsWith: "@exemple.invalid" } }, select: { id: true }, orderBy: { createdAt: "asc" } });
  if (!eleves.length) throw new Error("Aucun élève fictif : lancer d'abord prisma/seed-eleves-demo.ts.");
  const ids = eleves.map((e) => e.id);
  await prisma.visiteJour.deleteMany({ where: { userId: { in: ids } } });
  await prisma.activite.deleteMany({ where: { userId: { in: ids }, type: "lecon.terminee" } });
  await prisma.progression.deleteMany({ where: { userId: { in: ids } } });

  // Présences : une base qui monte doucement, moins le week-end, un pic les jours de live (mardis).
  const aujourdhui = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const visites: { userId: string; jour: Date }[] = [];
  for (let d = 89; d >= 0; d--) {
    const jour = new Date(aujourdhui.getTime() - d * JOUR);
    const semaine = jour.getUTCDay();
    const tendance = 0.12 + (89 - d) * 0.0012;
    const facteur = semaine === 0 || semaine === 6 ? 0.55 : semaine === 2 ? 1.6 : 1;
    for (const id of ids) if (hasard() < tendance * facteur) visites.push({ userId: id, jour });
  }
  await prisma.visiteJour.createMany({ data: visites, skipDuplicates: true });

  // Progression sur la formation de démonstration : chaque leçon perd des élèves, la troisième beaucoup.
  const lecons = await prisma.lecon.findMany({
    where: { module: { formation: { slug: "demonstration" } }, statut: "PUBLIEE", type: { not: "JALON" } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true },
  });
  const retenue = [0.82, 0.74, 0.46, 0.41, 0.36, 0.3];
  const progressions: { userId: string; leconId: string; statut: "TERMINEE"; termineeLe: Date }[] = [];
  const activites: { userId: string; type: string; details: { leconId: string }; createdAt: Date }[] = [];
  for (const id of ids) {
    const tirage = hasard();
    lecons.forEach((l, i) => {
      if (tirage < (retenue[i] ?? 0.25)) {
        const quand = new Date(aujourdhui.getTime() - Math.floor(hasard() * 84) * JOUR + 18 * 3_600_000);
        progressions.push({ userId: id, leconId: l.id, statut: "TERMINEE", termineeLe: quand });
        activites.push({ userId: id, type: "lecon.terminee", details: { leconId: l.id }, createdAt: quand });
      }
    });
  }
  await prisma.progression.createMany({ data: progressions, skipDuplicates: true });
  await prisma.activite.createMany({ data: activites });
  console.log(`${visites.length} présences, ${progressions.length} leçons terminées, sur ${ids.length} élèves fictifs.`);
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
