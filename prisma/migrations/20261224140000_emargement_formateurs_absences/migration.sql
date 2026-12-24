-- Émargement : une signature par formateur présent, absences motivées, signature par lien ou QR code, fenêtre réglable.
-- Additive : les anciennes colonnes de signature du formateur (CreneauEmargement."formateurNom", "formateurTrace",
-- "formateurSigneLe", "formateurSigneParId") restent en base, hors du schéma, pour l'ancienne version pendant la mise en ligne.

-- CreateEnum
CREATE TYPE "ModeSignature" AS ENUM ('COMPTE', 'LIEN');

-- AlterTable
ALTER TABLE "Reglages" ADD COLUMN     "emargement" JSONB;

-- AlterTable
ALTER TABLE "SignatureEmargement" ADD COLUMN     "mode" "ModeSignature" NOT NULL DEFAULT 'COMPTE';

-- CreateTable
CREATE TABLE "SignatureFormateurCreneau" (
    "id" TEXT NOT NULL,
    "creneauId" TEXT NOT NULL,
    "userId" TEXT,
    "nomSigne" TEXT NOT NULL,
    "trace" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "empreinte" TEXT,
    "signeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saisieParId" TEXT,

    CONSTRAINT "SignatureFormateurCreneau_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbsenceCreneau" (
    "creneauId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "justifiee" BOOLEAN NOT NULL,
    "motif" TEXT,
    "noteParId" TEXT,
    "noteLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbsenceCreneau_pkey" PRIMARY KEY ("creneauId","inscriptionId")
);

-- CreateIndex
CREATE INDEX "SignatureFormateurCreneau_userId_idx" ON "SignatureFormateurCreneau"("userId");

-- CreateIndex
CREATE INDEX "SignatureFormateurCreneau_saisieParId_idx" ON "SignatureFormateurCreneau"("saisieParId");

-- CreateIndex
CREATE UNIQUE INDEX "SignatureFormateurCreneau_creneauId_userId_key" ON "SignatureFormateurCreneau"("creneauId", "userId");

-- CreateIndex
CREATE INDEX "AbsenceCreneau_inscriptionId_idx" ON "AbsenceCreneau"("inscriptionId");

-- CreateIndex
CREATE INDEX "AbsenceCreneau_noteParId_idx" ON "AbsenceCreneau"("noteParId");

-- AddForeignKey
ALTER TABLE "SignatureFormateurCreneau" ADD CONSTRAINT "SignatureFormateurCreneau_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "CreneauEmargement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignatureFormateurCreneau" ADD CONSTRAINT "SignatureFormateurCreneau_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignatureFormateurCreneau" ADD CONSTRAINT "SignatureFormateurCreneau_saisieParId_fkey" FOREIGN KEY ("saisieParId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceCreneau" ADD CONSTRAINT "AbsenceCreneau_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "CreneauEmargement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceCreneau" ADD CONSTRAINT "AbsenceCreneau_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceCreneau" ADD CONSTRAINT "AbsenceCreneau_noteParId_fkey" FOREIGN KEY ("noteParId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reprise des signatures de formateur existantes. Le compte n'est relié que si son nom est celui du signataire ; sinon il
-- est noté comme celui qui a recueilli la signature. Pas d'empreinte : elles n'en avaient pas.
INSERT INTO "SignatureFormateurCreneau" ("id", "creneauId", "userId", "nomSigne", "trace", "signeLe", "saisieParId")
SELECT 'reprise_' || c."id", c."id",
  CASE WHEN u."name" = COALESCE(c."formateurNom", s."formateurNom", u."name") THEN u."id" END,
  COALESCE(c."formateurNom", s."formateurNom", u."name", 'Formateur'),
  c."formateurTrace", c."formateurSigneLe",
  CASE WHEN u."name" = COALESCE(c."formateurNom", s."formateurNom", u."name") THEN NULL ELSE u."id" END
FROM "CreneauEmargement" c
JOIN "SessionFormation" s ON s."id" = c."sessionId"
LEFT JOIN "user" u ON u."id" = c."formateurSigneParId"
WHERE c."formateurSigneLe" IS NOT NULL AND c."formateurTrace" IS NOT NULL;
