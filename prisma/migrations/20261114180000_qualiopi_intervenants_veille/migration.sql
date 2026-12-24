-- CreateEnum
CREATE TYPE "TypeVeille" AS ENUM ('REGLEMENTAIRE', 'METIERS', 'PEDAGOGIQUE');


-- CreateTable
CREATE TABLE "ProfilIntervenant" (
    "userId" TEXT NOT NULL,
    "domaines" TEXT,
    "diplomes" TEXT,
    "experience" TEXT,
    "formation" TEXT,
    "lienCv" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfilIntervenant_pkey" PRIMARY KEY ("userId")
);


-- CreateTable
CREATE TABLE "EvaluationIntervenant" (
    "id" TEXT NOT NULL,
    "intervenantId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "constat" TEXT NOT NULL,
    "auteur" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvaluationIntervenant_pkey" PRIMARY KEY ("id")
);


-- CreateTable
CREATE TABLE "EntreeVeille" (
    "id" TEXT NOT NULL,
    "type" "TypeVeille" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "lien" TEXT,
    "retenu" TEXT NOT NULL,
    "suite" TEXT,
    "ameliorationId" TEXT,
    "auteurId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntreeVeille_pkey" PRIMARY KEY ("id")
);


-- CreateIndex
CREATE INDEX "EvaluationIntervenant_intervenantId_date_idx" ON "EvaluationIntervenant"("intervenantId", "date");


-- CreateIndex
CREATE UNIQUE INDEX "EntreeVeille_ameliorationId_key" ON "EntreeVeille"("ameliorationId");


-- CreateIndex
CREATE INDEX "EntreeVeille_type_date_idx" ON "EntreeVeille"("type", "date");


-- AddForeignKey
ALTER TABLE "ProfilIntervenant" ADD CONSTRAINT "ProfilIntervenant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "EvaluationIntervenant" ADD CONSTRAINT "EvaluationIntervenant_intervenantId_fkey" FOREIGN KEY ("intervenantId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "EntreeVeille" ADD CONSTRAINT "EntreeVeille_ameliorationId_fkey" FOREIGN KEY ("ameliorationId") REFERENCES "ActionAmelioration"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "EntreeVeille" ADD CONSTRAINT "EntreeVeille_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
