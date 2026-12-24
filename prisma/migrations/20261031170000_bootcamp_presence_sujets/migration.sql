-- Bootcamp : présence aux lives, sujets de projet, thèmes proposés pour les lives, et leurs réglages sur l'offre (tag).
-- Les anciennes colonnes de vente du tag (20261031150000) restent jusqu'à une migration suivante.

-- CreateEnum
CREATE TYPE "SourcePresence" AS ENUM ('REJOINDRE', 'ADMIN');

-- CreateEnum
CREATE TYPE "StatutSujet" AS ENUM ('EN_ATTENTE', 'VALIDE', 'A_REVOIR');

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "consigneSujet" TEXT,
ADD COLUMN     "suiviPresence" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sujetAvant" TIMESTAMP(3),
ADD COLUMN     "sujetProjet" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "themesLives" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PresenceLive" (
    "evenementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "SourcePresence" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PresenceLive_pkey" PRIMARY KEY ("evenementId","userId")
);

-- CreateTable
CREATE TABLE "SujetProjet" (
    "id" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "statut" "StatutSujet" NOT NULL DEFAULT 'EN_ATTENTE',
    "commentaire" TEXT,
    "traiteLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SujetProjet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThemeLive" (
    "id" TEXT NOT NULL,
    "evenementId" TEXT NOT NULL,
    "userId" TEXT,
    "texte" TEXT NOT NULL,
    "traiteLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ThemeLive_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PresenceLive_userId_idx" ON "PresenceLive"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SujetProjet_tagId_userId_key" ON "SujetProjet"("tagId", "userId");

-- CreateIndex
CREATE INDEX "ThemeLive_evenementId_idx" ON "ThemeLive"("evenementId");

-- AddForeignKey
ALTER TABLE "PresenceLive" ADD CONSTRAINT "PresenceLive_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "Evenement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PresenceLive" ADD CONSTRAINT "PresenceLive_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SujetProjet" ADD CONSTRAINT "SujetProjet_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SujetProjet" ADD CONSTRAINT "SujetProjet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThemeLive" ADD CONSTRAINT "ThemeLive_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "Evenement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThemeLive" ADD CONSTRAINT "ThemeLive_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

