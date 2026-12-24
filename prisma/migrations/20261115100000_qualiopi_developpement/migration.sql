-- CreateEnum
CREATE TYPE "StatutPersonnel" AS ENUM ('SALARIE', 'DIRIGEANT', 'EXTERIEUR');

-- CreateEnum
CREATE TYPE "TypeDeveloppement" AS ENUM ('ENTRETIEN_PARCOURS', 'ETAT_DES_LIEUX', 'FORMATION', 'PRATIQUES', 'AUTRE');

-- AlterTable
ALTER TABLE "ProfilIntervenant" ADD COLUMN     "embaucheLe" TIMESTAMP(3),
ADD COLUMN     "statut" "StatutPersonnel";

-- CreateTable
CREATE TABLE "ActionDeveloppement" (
    "id" TEXT NOT NULL,
    "personneId" TEXT NOT NULL,
    "type" "TypeDeveloppement" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "intitule" TEXT NOT NULL,
    "detail" TEXT,
    "lien" TEXT,
    "compteRenduRemis" BOOLEAN NOT NULL DEFAULT false,
    "auteur" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActionDeveloppement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActionDeveloppement_personneId_date_idx" ON "ActionDeveloppement"("personneId", "date");

-- AddForeignKey
ALTER TABLE "ActionDeveloppement" ADD CONSTRAINT "ActionDeveloppement_personneId_fkey" FOREIGN KEY ("personneId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

