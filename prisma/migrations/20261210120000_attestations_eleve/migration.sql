-- Attestations produites par l'élève (« Factures et attestations », 2026-12-10). Additive : une table et un type.

-- CreateEnum
CREATE TYPE "TypeAttestationEleve" AS ENUM ('INSCRIPTION', 'FIN');

-- CreateTable
CREATE TABLE "AttestationEleve" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "TypeAttestationEleve" NOT NULL,
    "userId" TEXT NOT NULL,
    "formationId" TEXT NOT NULL,
    "empreinte" TEXT NOT NULL,
    "contenu" JSONB NOT NULL,
    "emiseLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttestationEleve_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AttestationEleve_code_key" ON "AttestationEleve"("code");

-- CreateIndex
CREATE INDEX "AttestationEleve_userId_idx" ON "AttestationEleve"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AttestationEleve_userId_formationId_type_empreinte_key" ON "AttestationEleve"("userId", "formationId", "type", "empreinte");

-- AddForeignKey
ALTER TABLE "AttestationEleve" ADD CONSTRAINT "AttestationEleve_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttestationEleve" ADD CONSTRAINT "AttestationEleve_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
