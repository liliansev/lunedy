// Contenu de démonstration pour tester les écrans. Base de développement uniquement : refuse toute autre base.
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL ?? "";
if (!/\/(lms_dev|lms_qualiopi|lunedy_demo)(\?|$)/.test(url)) {
  console.error("seed-demo refuse de tourner hors des bases lms_dev, lms_qualiopi et lunedy_demo.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const TEXTE = `## Préparer l'arrivée d'un nouveau collègue

Une arrivée réussie se prépare **avant** le premier jour : poste de travail, accès, planning de la première semaine.

> Désignez une personne à qui le nouveau collègue peut poser toutes ses questions.

### Les trois étapes

1. Préparer le poste et les accès.
2. Présenter l'équipe et les règles de sécurité.
3. Faire un point à la fin de la première semaine.

| Moment | Qui s'en charge |
|---|---|
| Avant l'arrivée | Le responsable |
| Premier jour | Le référent |
`;

const QUIZ = {
  questions: [
    {
      question: "Quand préparer les accès informatiques ?",
      options: ["Le premier jour", "Avant l’arrivée", "À la fin du premier mois"],
      bonne: 1,
      explication: "Un accès manquant bloque la première journée.",
    },
    {
      question: "À qui le nouveau collègue pose-t-il ses questions ?",
      options: ["À son référent", "À personne", "À tout le service en même temps"],
      bonne: 0,
      explication: "Un référent désigné évite que les questions restent sans réponse.",
    },
  ],
};

const CHECKLIST = {
  elements: [
    { id: "poste", texte: "Le poste de travail est installé." },
    { id: "acces", texte: "Les accès sont ouverts et testés." },
    { id: "securite", texte: "Les règles de sécurité sont présentées." },
    { id: "bilan", texte: "Le point de fin de semaine est au planning." },
  ],
};

async function main() {
  const tag = await prisma.tag.upsert({
    where: { cle: "demonstration" },
    update: {},
    create: { cle: "demonstration", nom: "Formation de démonstration", couleur: "VIOLET" },
  });
  await prisma.formation.deleteMany({ where: { slug: "demonstration" } });

  const formation = await prisma.formation.create({
    data: {
      slug: "demonstration",
      titre: "Démonstration du lecteur",
      sousTitre: "Formation de test, visible seulement en développement.",
      statut: "PUBLIEE",
      tags: { connect: { id: tag.id } },
      modules: {
        create: [
          {
            titre: "Module 1 · Découverte",
            position: 1,
            lecons: {
              create: [
                {
                  slug: "video-de-test",
                  titre: "Une vidéo de test",
                  type: "VIDEO",
                  statut: "PUBLIEE",
                  position: 1,
                  contenuMd: "Les ressources de cette leçon apparaîtront ici.",
                },
                { slug: "preparer-arrivee", titre: "Préparer l’arrivée d’un collègue", type: "TEXTE", statut: "PUBLIEE", position: 2, contenuMd: TEXTE },
                { slug: "quiz-arrivee", titre: "Quiz : bien accueillir", type: "QUIZ", statut: "PUBLIEE", position: 3, donnees: QUIZ },
                { slug: "jalon-module-1", titre: "Jalon : vous savez préparer une arrivée", type: "JALON", statut: "PUBLIEE", position: 4 },
              ],
            },
          },
          {
            titre: "Module 2 · Aller plus loin",
            position: 2,
            lecons: {
              create: [
                {
                  slug: "pour-aller-plus-loin",
                  titre: "Pour aller plus loin",
                  type: "TEXTE",
                  statut: "PUBLIEE",
                  position: 1,
                  contenuMd: "Une deuxième leçon texte, pour tester le passage d’un module à l’autre.",
                },
                {
                  slug: "premiere-semaine",
                  titre: "Check-list : la première semaine",
                  type: "CHECKLIST",
                  statut: "PUBLIEE",
                  position: 2,
                  donnees: CHECKLIST,
                },
              ],
            },
          },
        ],
      },
    },
    select: { id: true, modules: { select: { lecons: { where: { type: "VIDEO" }, select: { id: true } } } } },
  });
  const video = formation.modules.flatMap((m) => m.lecons)[0];
  console.info(`Formation de démonstration créée. Leçon sans vidéo, à relier depuis l'administration : ${video.id}`);
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
