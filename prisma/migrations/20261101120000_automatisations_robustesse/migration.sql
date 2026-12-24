-- Automatisations durables (lib/evenements-automatisations.ts, lib/automatisations.ts) : file d'attente générique des
-- événements, écrite dans la même transaction que ce qui les cause et reprise par un tour. Migration additive : les
-- anciennes colonnes de vente du tag restent en base.

-- CreateTable
CREATE TABLE "EvenementAutomatisation" (
    "id" TEXT NOT NULL,
    "type" "DeclencheurAutomatisation" NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceId" TEXT,
    "donnees" JSONB,
    "cle" TEXT,
    "profondeur" INTEGER NOT NULL DEFAULT 0,
    "origine" TEXT,
    "silencieux" BOOLEAN NOT NULL DEFAULT false,
    "faites" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "essais" INTEGER NOT NULL DEFAULT 0,
    "prochainEssaiLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "derniereErreur" TEXT,
    "verrouLe" TIMESTAMP(3),
    "traiteLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvenementAutomatisation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EvenementAutomatisation_cle_key" ON "EvenementAutomatisation"("cle");

-- CreateIndex
CREATE INDEX "EvenementAutomatisation_traiteLe_prochainEssaiLe_idx" ON "EvenementAutomatisation"("traiteLe", "prochainEssaiLe");

-- CreateIndex
CREATE INDEX "EvenementAutomatisation_userId_idx" ON "EvenementAutomatisation"("userId");

-- AddForeignKey
ALTER TABLE "EvenementAutomatisation" ADD CONSTRAINT "EvenementAutomatisation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
