-- Workflows (2026-11-02) : une automatisation devient un déclencheur, une audience et des étapes (actions à la suite,
-- attentes, conditions si / sinon) ; chaque déclenchement crée une exécution par membre. Les automatisations existantes
-- deviennent des workflows d'une seule étape ACTION, sans perte (réglages, cibles, secret et dernières réponses d'un appel
-- d'URL, alertes en attente).

-- CreateEnum
CREATE TYPE "TypeEtapeAutomatisation" AS ENUM ('ACTION', 'ATTENTE', 'CONDITION');

-- CreateEnum
CREATE TYPE "BrancheEtape" AS ENUM ('OUI', 'NON');

-- CreateEnum
CREATE TYPE "ConditionAutomatisation" AS ENUM ('A_TAG', 'A_GROUPE', 'FORMATION_TERMINEE', 'OFFRE_ACHETEE');

-- CreateEnum
CREATE TYPE "StatutExecutionAutomatisation" AS ENUM ('EN_COURS', 'EN_ATTENTE', 'TERMINEE', 'ECHEC', 'ARRETEE');

-- DropIndex
DROP INDEX "AlerteAutomatisation_evenementId_automatisationId_key";

-- AlterTable
ALTER TABLE "AlerteAutomatisation" ADD COLUMN     "etapeId" TEXT;

-- AlterTable : un brouillon naît inactif et peut n'avoir pas encore de déclencheur. Les colonnes d'action restent en
-- base (recopiées en étapes plus bas), hors du schéma : à supprimer par une migration suivante.
ALTER TABLE "Automatisation" ALTER COLUMN "action" DROP NOT NULL,
ADD COLUMN     "audienceRestreinte" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "declencheur" DROP NOT NULL,
ALTER COLUMN "active" SET DEFAULT false;

-- CreateTable
CREATE TABLE "EtapeAutomatisation" (
    "id" TEXT NOT NULL,
    "automatisationId" TEXT NOT NULL,
    "type" "TypeEtapeAutomatisation" NOT NULL,
    "parentId" TEXT,
    "branche" "BrancheEtape",
    "ordre" INTEGER NOT NULL,
    "action" "ActionAutomatisation",
    "condition" "ConditionAutomatisation",
    "config" JSONB NOT NULL DEFAULT '{}',
    "formationId" TEXT,
    "offreId" TEXT,
    "webhookSecret" TEXT,
    "webhookDernierCode" INTEGER,
    "webhookDerniereDureeMs" INTEGER,
    "webhookDernierAppelLe" TIMESTAMP(3),
    "webhookDerniereErreur" TEXT,
    "webhookEssaiCode" INTEGER,
    "webhookEssaiDureeMs" INTEGER,
    "webhookEssaiLe" TIMESTAMP(3),
    "webhookEssaiErreur" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EtapeAutomatisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionAutomatisation" (
    "id" TEXT NOT NULL,
    "automatisationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "evenementId" TEXT,
    "statut" "StatutExecutionAutomatisation" NOT NULL DEFAULT 'EN_COURS',
    "etapeId" TEXT,
    "etapeResume" TEXT,
    "attenteJusquA" TIMESTAMP(3),
    "reprendreLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "essais" INTEGER NOT NULL DEFAULT 0,
    "premierEssaiLe" TIMESTAMP(3),
    "derniereErreur" TEXT,
    "verrouLe" TIMESTAMP(3),
    "profondeur" INTEGER NOT NULL DEFAULT 0,
    "origine" TEXT,
    "silencieux" BOOLEAN NOT NULL DEFAULT false,
    "journal" JSONB NOT NULL DEFAULT '[]',
    "termineeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExecutionAutomatisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AutomatisationAudienceEtiquettes" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AutomatisationAudienceEtiquettes_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_AutomatisationAudienceGroupes" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AutomatisationAudienceGroupes_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_AutomatisationExclusionEtiquettes" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AutomatisationExclusionEtiquettes_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_EtapeAutomatisationGroupes" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EtapeAutomatisationGroupes_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_EtapeAutomatisationEtiquettes" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EtapeAutomatisationEtiquettes_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "EtapeAutomatisation_automatisationId_parentId_branche_ordre_idx" ON "EtapeAutomatisation"("automatisationId", "parentId", "branche", "ordre");

-- CreateIndex
CREATE INDEX "ExecutionAutomatisation_statut_reprendreLe_idx" ON "ExecutionAutomatisation"("statut", "reprendreLe");

-- CreateIndex
CREATE INDEX "ExecutionAutomatisation_automatisationId_createdAt_idx" ON "ExecutionAutomatisation"("automatisationId", "createdAt");

-- CreateIndex
CREATE INDEX "ExecutionAutomatisation_userId_createdAt_idx" ON "ExecutionAutomatisation"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionAutomatisation_evenementId_automatisationId_key" ON "ExecutionAutomatisation"("evenementId", "automatisationId");

-- CreateIndex
CREATE INDEX "_AutomatisationAudienceEtiquettes_B_index" ON "_AutomatisationAudienceEtiquettes"("B");

-- CreateIndex
CREATE INDEX "_AutomatisationAudienceGroupes_B_index" ON "_AutomatisationAudienceGroupes"("B");

-- CreateIndex
CREATE INDEX "_AutomatisationExclusionEtiquettes_B_index" ON "_AutomatisationExclusionEtiquettes"("B");

-- CreateIndex
CREATE INDEX "_EtapeAutomatisationGroupes_B_index" ON "_EtapeAutomatisationGroupes"("B");

-- CreateIndex
CREATE INDEX "_EtapeAutomatisationEtiquettes_B_index" ON "_EtapeAutomatisationEtiquettes"("B");

-- CreateIndex
CREATE UNIQUE INDEX "AlerteAutomatisation_evenementId_automatisationId_etapeId_key" ON "AlerteAutomatisation"("evenementId", "automatisationId", "etapeId");

-- AddForeignKey
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_automatisationId_fkey" FOREIGN KEY ("automatisationId") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "EtapeAutomatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtapeAutomatisation" ADD CONSTRAINT "EtapeAutomatisation_offreId_fkey" FOREIGN KEY ("offreId") REFERENCES "Offre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionAutomatisation" ADD CONSTRAINT "ExecutionAutomatisation_automatisationId_fkey" FOREIGN KEY ("automatisationId") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionAutomatisation" ADD CONSTRAINT "ExecutionAutomatisation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionAutomatisation" ADD CONSTRAINT "ExecutionAutomatisation_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "EvenementAutomatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionAutomatisation" ADD CONSTRAINT "ExecutionAutomatisation_etapeId_fkey" FOREIGN KEY ("etapeId") REFERENCES "EtapeAutomatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlerteAutomatisation" ADD CONSTRAINT "AlerteAutomatisation_etapeId_fkey" FOREIGN KEY ("etapeId") REFERENCES "EtapeAutomatisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationAudienceEtiquettes" ADD CONSTRAINT "_AutomatisationAudienceEtiquettes_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationAudienceEtiquettes" ADD CONSTRAINT "_AutomatisationAudienceEtiquettes_B_fkey" FOREIGN KEY ("B") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationAudienceGroupes" ADD CONSTRAINT "_AutomatisationAudienceGroupes_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationAudienceGroupes" ADD CONSTRAINT "_AutomatisationAudienceGroupes_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationExclusionEtiquettes" ADD CONSTRAINT "_AutomatisationExclusionEtiquettes_A_fkey" FOREIGN KEY ("A") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AutomatisationExclusionEtiquettes" ADD CONSTRAINT "_AutomatisationExclusionEtiquettes_B_fkey" FOREIGN KEY ("B") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EtapeAutomatisationGroupes" ADD CONSTRAINT "_EtapeAutomatisationGroupes_A_fkey" FOREIGN KEY ("A") REFERENCES "EtapeAutomatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EtapeAutomatisationGroupes" ADD CONSTRAINT "_EtapeAutomatisationGroupes_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EtapeAutomatisationEtiquettes" ADD CONSTRAINT "_EtapeAutomatisationEtiquettes_A_fkey" FOREIGN KEY ("A") REFERENCES "EtapeAutomatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EtapeAutomatisationEtiquettes" ADD CONSTRAINT "_EtapeAutomatisationEtiquettes_B_fkey" FOREIGN KEY ("B") REFERENCES "Etiquette"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise : chaque automatisation existante devient un workflow d'une étape ACTION (identifiant « etape_<automatisation> »)
INSERT INTO "EtapeAutomatisation" (
  "id", "automatisationId", "type", "ordre", "action", "config",
  "webhookSecret", "webhookDernierCode", "webhookDerniereDureeMs", "webhookDernierAppelLe", "webhookDerniereErreur",
  "webhookEssaiCode", "webhookEssaiDureeMs", "webhookEssaiLe", "webhookEssaiErreur", "createdAt", "updatedAt"
)
SELECT
  'etape_' || a."id", a."id", 'ACTION', 0, a."action",
  jsonb_strip_nulls(jsonb_build_object(
    'dureeJours', CASE WHEN a."action" = 'DONNER_GROUPES' THEN a."dureeJours" END,
    'envoyerEmail', CASE WHEN a."action" = 'DONNER_GROUPES' THEN a."envoyerEmail" END,
    'emailObjet', CASE WHEN a."action" = 'ENVOYER_EMAIL' THEN a."emailObjet" END,
    'emailMessage', CASE WHEN a."action" = 'ENVOYER_EMAIL' THEN a."emailMessage" END,
    'alerteMessage', CASE WHEN a."action" = 'ALERTER' THEN a."alerteMessage" END,
    'webhookUrl', CASE WHEN a."action" = 'APPELER_URL' THEN a."webhookUrl" END
  )),
  a."webhookSecret", a."webhookDernierCode", a."webhookDerniereDureeMs", a."webhookDernierAppelLe", a."webhookDerniereErreur",
  a."webhookEssaiCode", a."webhookEssaiDureeMs", a."webhookEssaiLe", a."webhookEssaiErreur", a."createdAt", CURRENT_TIMESTAMP
FROM "Automatisation" a
WHERE a."action" IS NOT NULL;

-- Cibles : groupes d'accès et tags (A = automatisation, B = groupe ou tag)
INSERT INTO "_EtapeAutomatisationGroupes" ("A", "B")
SELECT 'etape_' || c."A", c."B" FROM "_AutomatisationGroupesCibles" c
JOIN "EtapeAutomatisation" e ON e."id" = 'etape_' || c."A";

INSERT INTO "_EtapeAutomatisationEtiquettes" ("A", "B")
SELECT 'etape_' || c."A", c."B" FROM "_AutomatisationEtiquettesCibles" c
JOIN "EtapeAutomatisation" e ON e."id" = 'etape_' || c."A";

-- Alertes en attente : rattachées à l'étape qui porte désormais leur message
UPDATE "AlerteAutomatisation" al SET "etapeId" = 'etape_' || al."automatisationId"
WHERE al."etapeId" IS NULL AND EXISTS (SELECT 1 FROM "EtapeAutomatisation" e WHERE e."id" = 'etape_' || al."automatisationId");
