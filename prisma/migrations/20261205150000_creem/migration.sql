-- Creem remplace Stripe pour les nouvelles formules des offres. Additive : les
-- formules Stripe existantes gardent leurs identifiants.
CREATE TYPE "FournisseurPaiement" AS ENUM ('STRIPE', 'CREEM');

ALTER TABLE "Formule" ADD COLUMN "fournisseur" "FournisseurPaiement" NOT NULL DEFAULT 'STRIPE';
ALTER TABLE "Formule" ADD COLUMN "creemProduitId" TEXT;
ALTER TABLE "Formule" ALTER COLUMN "stripePrixId" DROP NOT NULL;
ALTER TABLE "Formule" ALTER COLUMN "stripeLienId" DROP NOT NULL;
CREATE UNIQUE INDEX "Formule_creemProduitId_key" ON "Formule"("creemProduitId");

ALTER TABLE "Acces" ADD COLUMN "abonnementCreemId" TEXT;
CREATE INDEX "Acces_abonnementCreemId_idx" ON "Acces"("abonnementCreemId");

CREATE TABLE "EvenementCreem" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "traiteLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvenementCreem_pkey" PRIMARY KEY ("id")
);
