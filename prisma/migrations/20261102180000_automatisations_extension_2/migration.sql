-- Extension des automatisations du 2026-11-02 (additive seulement) : nouveaux déclencheurs, conditions, actions et
-- l'objectif (étape OBJECTIF), sources leçon et live, seuil et délai en heures, cibles des étapes (leçon, module, live,
-- automatisations dont sortir), notes de la fiche élève et ouvertures de module par élève. Aucune valeur d'enum ajoutée
-- ici n'est utilisée dans cette migration (PostgreSQL l'interdit dans la transaction qui l'ajoute).

-- AlterEnum
ALTER TYPE "ActionAutomatisation" ADD VALUE 'SORTIR_AUTOMATISATIONS';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'PROLONGER_ACCES';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'NOTE_FICHE';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'INSCRIRE_RAPPEL_LIVE';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'OUVRIR_MODULE';

-- AlterEnum
ALTER TYPE "ConditionAutomatisation" ADD VALUE 'PROGRESSION_MIN';
ALTER TYPE "ConditionAutomatisation" ADD VALUE 'LIVRABLE';
ALTER TYPE "ConditionAutomatisation" ADD VALUE 'CONNEXION';
ALTER TYPE "ConditionAutomatisation" ADD VALUE 'ABONNEMENT_ACTIF';
ALTER TYPE "ConditionAutomatisation" ADD VALUE 'PRESENT_LIVE';

-- AlterEnum
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'ACCES_EXPIRE_BIENTOT';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'LIVRABLE_DEPOSE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'LIVRABLE_CORRIGE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'PROGRESSION_ATTEINTE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'PAIEMENT_ECHOUE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'LIVE_PRESENT';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'LIVE_ABSENT';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'QUESTION_POSEE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'QUESTION_SANS_REPONSE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'QUIZ_ECHOUE';

-- AlterEnum
ALTER TYPE "TypeEtapeAutomatisation" ADD VALUE 'OBJECTIF';

-- AlterTable
ALTER TABLE "Automatisation" ADD COLUMN "delaiHeures" INTEGER,
ADD COLUMN "leconSourceId" TEXT,
ADD COLUMN "liveSourceId" TEXT,
ADD COLUMN "seuil" INTEGER;

-- AlterTable
ALTER TABLE "EtapeAutomatisation" ADD COLUMN "leconId" TEXT,
ADD COLUMN "liveId" TEXT,
ADD COLUMN "moduleId" TEXT;

-- CreateTable
CREATE TABLE "NoteFiche" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "auteurId" TEXT,
    "automatisationId" TEXT,
    "etapeId" TEXT,
    "origine" TEXT,
    "cle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoteFiche_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OuvertureModule" (
    "userId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "automatisationId" TEXT,
    "origine" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OuvertureModule_pkey" PRIMARY KEY ("userId","moduleId")
);

-- CreateTable
CREATE TABLE "_EtapeSortieAutomatisations" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_EtapeSortieAutomatisations_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "NoteFiche_cle_key" ON "NoteFiche"("cle");
CREATE INDEX "NoteFiche_userId_createdAt_idx" ON "NoteFiche"("userId", "createdAt");
CREATE INDEX "OuvertureModule_moduleId_idx" ON "OuvertureModule"("moduleId");
CREATE INDEX "_EtapeSortieAutomatisations_B_index" ON "_EtapeSortieAutomatisations"("B");
CREATE INDEX "Automatisation_leconSourceId_idx" ON "Automatisation"("leconSourceId");
CREATE INDEX "Automatisation_liveSourceId_idx" ON "Automatisation"("liveSourceId");

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_leconSourceId_fkey" FOREIGN KEY ("leconSourceId") REFERENCES "Lecon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_liveSourceId_fkey" FOREIGN KEY ("liveSourceId") REFERENCES "Evenement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_leconId_fkey" FOREIGN KEY ("leconId") REFERENCES "Lecon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_liveId_fkey" FOREIGN KEY ("liveId") REFERENCES "Evenement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "NoteFiche" ADD CONSTRAINT "NoteFiche_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoteFiche" ADD CONSTRAINT "NoteFiche_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "NoteFiche" ADD CONSTRAINT "NoteFiche_automatisationId_fkey" FOREIGN KEY ("automatisationId") REFERENCES "Automatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "NoteFiche" ADD CONSTRAINT "NoteFiche_etapeId_fkey" FOREIGN KEY ("etapeId") REFERENCES "EtapeAutomatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OuvertureModule" ADD CONSTRAINT "OuvertureModule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OuvertureModule" ADD CONSTRAINT "OuvertureModule_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OuvertureModule" ADD CONSTRAINT "OuvertureModule_automatisationId_fkey" FOREIGN KEY ("automatisationId") REFERENCES "Automatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_EtapeSortieAutomatisations" ADD CONSTRAINT "_EtapeSortieAutomatisations_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_EtapeSortieAutomatisations" ADD CONSTRAINT "_EtapeSortieAutomatisations_B_fkey" FOREIGN KEY ("B") REFERENCES "EtapeAutomatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
