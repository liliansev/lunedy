-- Tags (étiquettes de segmentation des membres) et automatisations (lib/etiquettes.ts, lib/automatisations.ts).
-- Migration additive : les anciennes colonnes de vente du tag (stripePrixId, stripeLienId, lienPaiement, modeVente,
-- prixCentimes, nbEcheances, enVente, stripeProduitId), hors du schéma, restent en base.

-- CreateEnum
CREATE TYPE "SourceEtiquette" AS ENUM ('MAIN', 'AUTOMATISATION', 'IMPORT');

-- CreateEnum
CREATE TYPE "DeclencheurAutomatisation" AS ENUM ('TAG_AJOUTE', 'TAG_RETIRE', 'OFFRE_ACHETEE', 'ACCES_TERMINE');

-- CreateEnum
CREATE TYPE "ActionAutomatisation" AS ENUM ('DONNER_GROUPES', 'RETIRER_GROUPES', 'AJOUTER_TAGS', 'RETIRER_TAGS');

-- AlterEnum
ALTER TYPE "OrigineAcces" ADD VALUE 'AUTOMATISATION';

-- AlterTable
ALTER TABLE "Acces" ADD COLUMN     "finTraiteeLe" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Etiquette" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "couleur" "CouleurTag" NOT NULL,
    "archiveLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Etiquette_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtiquetteMembre" (
    "etiquetteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "SourceEtiquette" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EtiquetteMembre_pkey" PRIMARY KEY ("etiquetteId","userId")
);

-- CreateTable
CREATE TABLE "Automatisation" (
    "id" TEXT NOT NULL,
    "nom" TEXT,
    "declencheur" "DeclencheurAutomatisation" NOT NULL,
    "etiquetteSourceId" TEXT,
    "offreSourceId" TEXT,
    "groupeSourceId" TEXT,
    "action" "ActionAutomatisation" NOT NULL,
    "dureeJours" INTEGER,
    "envoyerEmail" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Automatisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AutomatisationGroupesCibles" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AutomatisationGroupesCibles_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_AutomatisationEtiquettesCibles" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AutomatisationEtiquettesCibles_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Etiquette_nom_key" ON "Etiquette"("nom");

-- CreateIndex
CREATE INDEX "EtiquetteMembre_userId_idx" ON "EtiquetteMembre"("userId");

-- CreateIndex
CREATE INDEX "Automatisation_etiquetteSourceId_idx" ON "Automatisation"("etiquetteSourceId");

-- CreateIndex
CREATE INDEX "Automatisation_offreSourceId_idx" ON "Automatisation"("offreSourceId");

-- CreateIndex
CREATE INDEX "Automatisation_groupeSourceId_idx" ON "Automatisation"("groupeSourceId");

-- CreateIndex
CREATE INDEX "_AutomatisationGroupesCibles_B_index" ON "_AutomatisationGroupesCibles"("B");

-- CreateIndex
CREATE INDEX "_AutomatisationEtiquettesCibles_B_index" ON "_AutomatisationEtiquettesCibles"("B");

-- AddForeignKey
ALTER TABLE "EtiquetteMembre" ADD CONSTRAINT "EtiquetteMembre_etiquetteId_fkey" FOREIGN KEY ("etiquetteId") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetteMembre" ADD CONSTRAINT "EtiquetteMembre_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_etiquetteSourceId_fkey" FOREIGN KEY ("etiquetteSourceId") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_offreSourceId_fkey" FOREIGN KEY ("offreSourceId") REFERENCES "Offre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_groupeSourceId_fkey" FOREIGN KEY ("groupeSourceId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationGroupesCibles" ADD CONSTRAINT "_AutomatisationGroupesCibles_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationGroupesCibles" ADD CONSTRAINT "_AutomatisationGroupesCibles_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationEtiquettesCibles" ADD CONSTRAINT "_AutomatisationEtiquettesCibles_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationEtiquettesCibles" ADD CONSTRAINT "_AutomatisationEtiquettesCibles_B_fkey" FOREIGN KEY ("B") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Les accès déjà terminés (retirés, ou date de fin passée) avant la mise en service ne déclenchent aucune automatisation
-- « accès terminé » : ils sont marqués traités.
UPDATE "Acces" SET "finTraiteeLe" = CURRENT_TIMESTAMP
WHERE "finTraiteeLe" IS NULL AND ("retireLe" IS NOT NULL OR ("fin" IS NOT NULL AND "fin" <= CURRENT_TIMESTAMP));
