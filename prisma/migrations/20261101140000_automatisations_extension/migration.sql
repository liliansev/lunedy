-- Extension des automatisations (2026-11-01, lib/automatisations.ts) : déclencheurs « groupe d'accès donné », formation
-- ou module terminé, délai après l'arrivée dans un groupe, inactivité ; actions « envoyer un e-mail », « m'envoyer une
-- alerte », « appeler une URL » ; préférence des e-mails d'automatisations ; alertes en attente de regroupement.
-- Additive : les anciennes colonnes de vente du tag restent en base. Les nouvelles valeurs d'enum ne servent pas dans
-- cette migration (PostgreSQL 12 et plus les accepte alors dans une transaction).

-- AlterEnum
ALTER TYPE "ActionAutomatisation" ADD VALUE 'ENVOYER_EMAIL';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'ALERTER';
ALTER TYPE "ActionAutomatisation" ADD VALUE 'APPELER_URL';

-- AlterEnum
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'ACCES_DONNE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'FORMATION_TERMINEE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'MODULE_TERMINE';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'DELAI_APRES_ACCES';
ALTER TYPE "DeclencheurAutomatisation" ADD VALUE 'INACTIF';

-- AlterTable
ALTER TABLE "Automatisation" ADD COLUMN     "actifDepuis" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "alerteMessage" TEXT,
ADD COLUMN     "delaiJours" INTEGER,
ADD COLUMN     "emailMessage" TEXT,
ADD COLUMN     "emailObjet" TEXT,
ADD COLUMN     "formationSourceId" TEXT,
ADD COLUMN     "moduleSourceId" TEXT,
ADD COLUMN     "webhookDernierAppelLe" TIMESTAMP(3),
ADD COLUMN     "webhookDernierCode" INTEGER,
ADD COLUMN     "webhookDerniereDureeMs" INTEGER,
ADD COLUMN     "webhookDerniereErreur" TEXT,
ADD COLUMN     "webhookSecret" TEXT,
ADD COLUMN     "webhookUrl" TEXT;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "emailsAutomatisations" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "AlerteAutomatisation" (
    "id" TEXT NOT NULL,
    "automatisationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "evenementId" TEXT NOT NULL,
    "declencheur" "DeclencheurAutomatisation" NOT NULL,
    "source" TEXT NOT NULL,
    "envoyeeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlerteAutomatisation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AlerteAutomatisation_envoyeeLe_automatisationId_idx" ON "AlerteAutomatisation"("envoyeeLe", "automatisationId");

-- CreateIndex
CREATE UNIQUE INDEX "AlerteAutomatisation_evenementId_automatisationId_key" ON "AlerteAutomatisation"("evenementId", "automatisationId");

-- CreateIndex
CREATE INDEX "Automatisation_formationSourceId_idx" ON "Automatisation"("formationSourceId");

-- CreateIndex
CREATE INDEX "Automatisation_moduleSourceId_idx" ON "Automatisation"("moduleSourceId");

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_formationSourceId_fkey" FOREIGN KEY ("formationSourceId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_moduleSourceId_fkey" FOREIGN KEY ("moduleSourceId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlerteAutomatisation" ADD CONSTRAINT "AlerteAutomatisation_automatisationId_fkey" FOREIGN KEY ("automatisationId") REFERENCES "Automatisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlerteAutomatisation" ADD CONSTRAINT "AlerteAutomatisation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
