-- CreateEnum
CREATE TYPE "StatutSignatureConvention" AS ENUM ('ENVOYEE', 'SIGNEE_CLIENT', 'COMPLETE', 'ANNULEE');

-- CreateTable
CREATE TABLE "SignatureConvention" (
    "id" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "active" BOOLEAN DEFAULT true,
    "statut" "StatutSignatureConvention" NOT NULL DEFAULT 'ENVOYEE',
    "modele" TEXT NOT NULL,
    "fichier" TEXT NOT NULL,
    "original" BYTEA NOT NULL,
    "originalEmpreinte" TEXT NOT NULL,
    "signataireNom" TEXT NOT NULL,
    "signataireQualite" TEXT,
    "signataireEmail" TEXT NOT NULL,
    "envoyeLe" TIMESTAMP(3),
    "envoyeParId" TEXT,
    "relanceLe" TIMESTAMP(3),
    "consulteLe" TIMESTAMP(3),
    "clientTrace" TEXT,
    "clientSigneLe" TIMESTAMP(3),
    "clientIp" TEXT,
    "clientUserAgent" TEXT,
    "clientEmpreinte" TEXT,
    "organismeNom" TEXT,
    "organismeQualite" TEXT,
    "organismeTrace" TEXT,
    "organismeSigneLe" TIMESTAMP(3),
    "organismeIp" TEXT,
    "organismeUserAgent" TEXT,
    "organismeEmpreinte" TEXT,
    "organismeParId" TEXT,
    "signe" BYTEA,
    "signeEmpreinte" TEXT,
    "annuleLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignatureConvention_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SignatureConvention_inscriptionId_active_key" ON "SignatureConvention"("inscriptionId", "active");

-- AddForeignKey
ALTER TABLE "SignatureConvention" ADD CONSTRAINT "SignatureConvention_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
