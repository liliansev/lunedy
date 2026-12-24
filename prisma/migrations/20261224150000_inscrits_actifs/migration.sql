-- CreateTable
CREATE TABLE "VisiteFormation" (
    "userId" TEXT NOT NULL,
    "formationId" TEXT NOT NULL,
    "jour" DATE NOT NULL,

    CONSTRAINT "VisiteFormation_pkey" PRIMARY KEY ("userId","formationId","jour")
);

-- CreateTable
CREATE TABLE "ActifMois" (
    "id" TEXT NOT NULL,
    "mois" DATE NOT NULL,
    "userId" TEXT,
    "motifs" TEXT[],
    "premierLe" DATE NOT NULL,

    CONSTRAINT "ActifMois_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComptageMois" (
    "mois" DATE NOT NULL,
    "actifs" INTEGER NOT NULL,
    "inactifs" INTEGER NOT NULL,
    "jamaisVenus" INTEGER NOT NULL,
    "aVenir" INTEGER NOT NULL,
    "abandons" INTEGER NOT NULL,
    "anciens" INTEGER NOT NULL,
    "figeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComptageMois_pkey" PRIMARY KEY ("mois")
);

-- CreateIndex
CREATE INDEX "VisiteFormation_jour_idx" ON "VisiteFormation"("jour");

-- CreateIndex
CREATE INDEX "ActifMois_userId_idx" ON "ActifMois"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ActifMois_mois_userId_key" ON "ActifMois"("mois", "userId");

-- AddForeignKey
ALTER TABLE "VisiteFormation" ADD CONSTRAINT "VisiteFormation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisiteFormation" ADD CONSTRAINT "VisiteFormation_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActifMois" ADD CONSTRAINT "ActifMois_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

