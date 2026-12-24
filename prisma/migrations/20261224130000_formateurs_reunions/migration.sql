-- Formateurs avec un droit par session, formateurs par créneau, plusieurs salles de réunion par créneau et par live.

-- CreateEnum
CREATE TYPE "DroitFormateur" AS ENUM ('REFERENT', 'INTERVENANT');

-- CreateTable
CREATE TABLE "FormateurSession" (
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "droit" "DroitFormateur" NOT NULL DEFAULT 'INTERVENANT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormateurSession_pkey" PRIMARY KEY ("sessionId","userId")
);

-- CreateTable
CREATE TABLE "CreneauFormateur" (
    "creneauId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "CreneauFormateur_pkey" PRIMARY KEY ("creneauId","userId")
);

-- CreateTable
CREATE TABLE "LienReunion" (
    "id" TEXT NOT NULL,
    "creneauId" TEXT,
    "evenementId" TEXT,
    "libelle" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "formateurId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LienReunion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_InscriptionToLienReunion" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_InscriptionToLienReunion_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "FormateurSession_userId_idx" ON "FormateurSession"("userId");

-- CreateIndex
CREATE INDEX "CreneauFormateur_userId_idx" ON "CreneauFormateur"("userId");

-- CreateIndex
CREATE INDEX "LienReunion_creneauId_position_idx" ON "LienReunion"("creneauId", "position");

-- CreateIndex
CREATE INDEX "LienReunion_evenementId_position_idx" ON "LienReunion"("evenementId", "position");

-- CreateIndex
CREATE INDEX "_InscriptionToLienReunion_B_index" ON "_InscriptionToLienReunion"("B");

-- AddForeignKey
ALTER TABLE "FormateurSession" ADD CONSTRAINT "FormateurSession_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormateurSession" ADD CONSTRAINT "FormateurSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreneauFormateur" ADD CONSTRAINT "CreneauFormateur_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "CreneauEmargement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreneauFormateur" ADD CONSTRAINT "CreneauFormateur_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LienReunion" ADD CONSTRAINT "LienReunion_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "CreneauEmargement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LienReunion" ADD CONSTRAINT "LienReunion_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "Evenement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LienReunion" ADD CONSTRAINT "LienReunion_formateurId_fkey" FOREIGN KEY ("formateurId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InscriptionToLienReunion" ADD CONSTRAINT "_InscriptionToLienReunion_A_fkey" FOREIGN KEY ("A") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InscriptionToLienReunion" ADD CONSTRAINT "_InscriptionToLienReunion_B_fkey" FOREIGN KEY ("B") REFERENCES "LienReunion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Une salle appartient à un créneau ou à un live, jamais aux deux ni à aucun
ALTER TABLE "LienReunion" ADD CONSTRAINT "LienReunion_un_seul_parent" CHECK (("creneauId" IS NULL) <> ("evenementId" IS NULL));

-- Les formateurs déjà confiés gardent les droits qu'ils avaient (voir la session, signer) : INTERVENANT
INSERT INTO "FormateurSession" ("sessionId", "userId", "droit")
SELECT "A", "B", 'INTERVENANT' FROM "_SessionFormateurs"
ON CONFLICT DO NOTHING;

-- "_SessionFormateurs" reste en base, hors du schéma : la version précédente la lit encore pendant la mise en ligne. Une
-- migration suivante la supprimera.
