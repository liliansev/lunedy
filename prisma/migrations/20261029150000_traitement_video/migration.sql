-- CreateEnum
CREATE TYPE "StatutTraitementVideo" AS ENUM ('ENVOI', 'EN_ATTENTE', 'EN_COURS', 'PRETE', 'ECHEC');

-- CreateTable
CREATE TABLE "TraitementVideo" (
    "id" TEXT NOT NULL,
    "leconId" TEXT NOT NULL,
    "statut" "StatutTraitementVideo" NOT NULL DEFAULT 'ENVOI',
    "nomFichier" TEXT NOT NULL,
    "taille" BIGINT NOT NULL,
    "cleSource" TEXT NOT NULL,
    "uploadId" TEXT,
    "progression" INTEGER NOT NULL DEFAULT 0,
    "erreur" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TraitementVideo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TraitementVideo_statut_createdAt_idx" ON "TraitementVideo"("statut", "createdAt");

-- CreateIndex
CREATE INDEX "TraitementVideo_leconId_createdAt_idx" ON "TraitementVideo"("leconId", "createdAt");

-- AddForeignKey
ALTER TABLE "TraitementVideo" ADD CONSTRAINT "TraitementVideo_leconId_fkey" FOREIGN KEY ("leconId") REFERENCES "Lecon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

