-- Première publication d'une formation ou d'une leçon : à partir de là, son adresse ne suit plus son titre.
ALTER TABLE "Formation" ADD COLUMN "publieeLe" TIMESTAMP(3);
ALTER TABLE "Lecon" ADD COLUMN "publieeLe" TIMESTAMP(3);

-- Ce qui est déjà publié l'a été au plus tard à sa création.
UPDATE "Formation" SET "publieeLe" = "createdAt" WHERE "statut" = 'PUBLIEE';
UPDATE "Lecon" SET "publieeLe" = "createdAt" WHERE "statut" = 'PUBLIEE';
