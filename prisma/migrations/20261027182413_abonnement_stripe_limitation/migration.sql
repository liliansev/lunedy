-- AlterTable
ALTER TABLE "Acces" ADD COLUMN     "abonnementStripeId" TEXT,
ADD COLUMN     "stripeEvenementLe" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "rateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "rateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rateLimit_key_key" ON "rateLimit"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Acces_abonnementStripeId_key" ON "Acces"("abonnementStripeId");

