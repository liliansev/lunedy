-- Outils de facturation reliés (Pennylane, Qonto) : additive, trois tables neuves, rien à reprendre.
-- CreateEnum
CREATE TYPE "OutilFacturation" AS ENUM ('PENNYLANE', 'QONTO');

-- CreateEnum
CREATE TYPE "StatutFactureExterne" AS ENUM ('A_VERIFIER', 'BROUILLON', 'A_PAYER', 'PAYEE');

-- CreateTable
CREATE TABLE "ConnexionFacturation" (
    "id" TEXT NOT NULL DEFAULT 'unique',
    "outil" "OutilFacturation" NOT NULL,
    "cle" TEXT NOT NULL,
    "compteId" TEXT NOT NULL,
    "compteNom" TEXT NOT NULL,
    "comptes" JSONB,
    "iban" TEXT,
    "relieeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConnexionFacturation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FactureExterne" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "outil" "OutilFacturation" NOT NULL,
    "compteId" TEXT NOT NULL,
    "externeId" TEXT,
    "numero" TEXT,
    "statut" "StatutFactureExterne" NOT NULL DEFAULT 'A_VERIFIER',
    "payeur" TEXT NOT NULL,
    "montantCentimes" INTEGER NOT NULL,
    "luLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FactureExterne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LigneFactureExterne" (
    "id" TEXT NOT NULL,
    "factureId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,

    CONSTRAINT "LigneFactureExterne_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FactureExterne_sessionId_idx" ON "FactureExterne"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "LigneFactureExterne_inscriptionId_key" ON "LigneFactureExterne"("inscriptionId");

-- CreateIndex
CREATE INDEX "LigneFactureExterne_factureId_idx" ON "LigneFactureExterne"("factureId");

-- AddForeignKey
ALTER TABLE "FactureExterne" ADD CONSTRAINT "FactureExterne_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LigneFactureExterne" ADD CONSTRAINT "LigneFactureExterne_factureId_fkey" FOREIGN KEY ("factureId") REFERENCES "FactureExterne"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LigneFactureExterne" ADD CONSTRAINT "LigneFactureExterne_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
