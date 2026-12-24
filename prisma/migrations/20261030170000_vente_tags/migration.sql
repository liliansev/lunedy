-- Vente d'un tag par lien de paiement Stripe (produit, prix, lien, mode, prix TTC en centimes, état de vente)
-- CreateEnum
CREATE TYPE "ModeVente" AS ENUM ('UNIQUE', 'MENSUEL', 'ANNUEL');

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "enVente" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lienPaiement" TEXT,
ADD COLUMN     "modeVente" "ModeVente",
ADD COLUMN     "prixCentimes" INTEGER,
ADD COLUMN     "stripeLienId" TEXT,
ADD COLUMN     "stripePrixId" TEXT,
ADD COLUMN     "stripeProduitId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Tag_stripeProduitId_key" ON "Tag"("stripeProduitId");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_stripeLienId_key" ON "Tag"("stripeLienId");

