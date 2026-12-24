-- CreateTable
CREATE TABLE "RappelEvenement" (
    "evenementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "envoyeLe" TIMESTAMP(3),
    "essais" INTEGER NOT NULL DEFAULT 0,
    "essaiLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RappelEvenement_pkey" PRIMARY KEY ("evenementId","userId")
);

-- CreateIndex
CREATE INDEX "RappelEvenement_userId_idx" ON "RappelEvenement"("userId");

-- AddForeignKey
ALTER TABLE "RappelEvenement" ADD CONSTRAINT "RappelEvenement_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "Evenement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RappelEvenement" ADD CONSTRAINT "RappelEvenement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

