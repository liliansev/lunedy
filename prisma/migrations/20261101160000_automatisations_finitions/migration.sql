-- Finitions des automatisations (2026-11-01, après relecture) : dernier essai d'un appel d'URL à part de la dernière vraie
-- réponse ; état des alertes en attente (raison, dernière tentative, e-mail qui les a portées). Additive.

-- AlterTable
ALTER TABLE "AlerteAutomatisation" ADD COLUMN     "attente" TEXT,
ADD COLUMN     "lot" TEXT,
ADD COLUMN     "tentativeLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Automatisation" ADD COLUMN     "webhookEssaiCode" INTEGER,
ADD COLUMN     "webhookEssaiDureeMs" INTEGER,
ADD COLUMN     "webhookEssaiErreur" TEXT,
ADD COLUMN     "webhookEssaiLe" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "AlerteAutomatisation_lot_idx" ON "AlerteAutomatisation"("lot");
