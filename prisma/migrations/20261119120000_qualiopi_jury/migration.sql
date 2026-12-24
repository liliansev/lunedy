-- Pack Qualiopi, épreuves de certification avec jury (branche claude/jury, 2026-11-19) : migration additive seulement.

-- Le nouveau rôle n'est utilisé par aucune instruction de cette migration (ADD VALUE dans un bloc transactionnel)
ALTER TYPE "Role" ADD VALUE 'JURY';

-- CreateEnum
CREATE TYPE "TypeCertification" AS ENUM ('RNCP', 'RS', 'AUTRE');

-- CreateEnum
CREATE TYPE "ModaliteEpreuve" AS ENUM ('PRESENTIEL', 'VISIO');

-- CreateEnum
CREATE TYPE "StatutPassage" AS ENUM ('A_PLANIFIER', 'PLANIFIE', 'PASSE', 'ABSENT', 'REPORTE');

-- CreateEnum
CREATE TYPE "DecisionJury" AS ENUM ('VALIDE', 'NON_VALIDE');

-- CreateTable
CREATE TABLE "GrilleEvaluation" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "certificationType" "TypeCertification" NOT NULL DEFAULT 'RNCP',
    "certificationCode" TEXT,
    "certificationIntitule" TEXT NOT NULL,
    "blocCode" TEXT,
    "blocIntitule" TEXT,
    "certificateurNom" TEXT,
    "certificateurSiret" TEXT,
    "mentionPied" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archiveeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrilleEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetenceGrille" (
    "id" TEXT NOT NULL,
    "grilleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "intitule" TEXT NOT NULL,
    "seuil" INTEGER,

    CONSTRAINT "CompetenceGrille_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CritereGrille" (
    "id" TEXT NOT NULL,
    "competenceId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "texte" TEXT NOT NULL,

    CONSTRAINT "CritereGrille_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EpreuveCertification" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "grilleId" TEXT NOT NULL,
    "intitule" TEXT,
    "modalite" "ModaliteEpreuve" NOT NULL DEFAULT 'PRESENTIEL',
    "lieu" TEXT,
    "lienVisio" TEXT,
    "dureePresentationMin" INTEGER NOT NULL DEFAULT 10,
    "dureeQuestionsMin" INTEGER NOT NULL DEFAULT 10,
    "dureeCreneauMin" INTEGER NOT NULL DEFAULT 30,
    "transitionMin" INTEGER NOT NULL DEFAULT 15,
    "instantane" JSONB,
    "instantaneLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EpreuveCertification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassageEpreuve" (
    "id" TEXT NOT NULL,
    "epreuveId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "debut" TIMESTAMP(3),
    "fin" TIMESTAMP(3),
    "statut" "StatutPassage" NOT NULL DEFAULT 'A_PLANIFIER',
    "reporteDepuis" TIMESTAMP(3),
    "invitationEnvoyeeLe" TIMESTAMP(3),
    "livrableRecuLe" TIMESTAMP(3),
    "synthese" TEXT,
    "syntheseVersion" INTEGER NOT NULL DEFAULT 0,
    "autoEvaluation" JSONB,
    "autoEvaluationLe" TIMESTAMP(3),
    "figeLe" TIMESTAMP(3),
    "contenuEmpreinte" TEXT,
    "scoreTotal" INTEGER,
    "scoreMax" INTEGER,
    "competencesValidees" INTEGER,
    "competencesTotal" INTEGER,
    "decision" "DecisionJury",
    "candidatTrace" TEXT,
    "candidatIp" TEXT,
    "candidatUserAgent" TEXT,
    "candidatEmpreinte" TEXT,
    "candidatSigneLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassageEpreuve_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassageJure" (
    "passageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nomSigne" TEXT,
    "trace" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "empreinte" TEXT,
    "signeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassageJure_pkey" PRIMARY KEY ("passageId","userId")
);

-- CreateTable (la contrainte CHECK n'est pas dans le schéma Prisma, qui ne sait pas l'écrire : ajoutée à la main)
CREATE TABLE "NotePassage" (
    "passageId" TEXT NOT NULL,
    "critereId" TEXT NOT NULL,
    "valeur" INTEGER,
    "observation" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "parId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotePassage_pkey" PRIMARY KEY ("passageId","critereId"),
    CONSTRAINT "NotePassage_valeur_check" CHECK ("valeur" IS NULL OR "valeur" BETWEEN 0 AND 2)
);

-- CreateIndex
CREATE INDEX "CompetenceGrille_grilleId_position_idx" ON "CompetenceGrille"("grilleId", "position");

-- CreateIndex
CREATE INDEX "CritereGrille_competenceId_position_idx" ON "CritereGrille"("competenceId", "position");

-- CreateIndex
CREATE INDEX "EpreuveCertification_sessionId_idx" ON "EpreuveCertification"("sessionId");

-- CreateIndex
CREATE INDEX "EpreuveCertification_grilleId_idx" ON "EpreuveCertification"("grilleId");

-- CreateIndex
CREATE UNIQUE INDEX "PassageEpreuve_epreuveId_inscriptionId_key" ON "PassageEpreuve"("epreuveId", "inscriptionId");

-- CreateIndex
CREATE INDEX "PassageEpreuve_epreuveId_debut_idx" ON "PassageEpreuve"("epreuveId", "debut");

-- CreateIndex
CREATE INDEX "PassageEpreuve_inscriptionId_idx" ON "PassageEpreuve"("inscriptionId");

-- CreateIndex
CREATE INDEX "PassageEpreuve_figeLe_idx" ON "PassageEpreuve"("figeLe");

-- CreateIndex
CREATE INDEX "PassageJure_userId_idx" ON "PassageJure"("userId");

-- AddForeignKey
ALTER TABLE "CompetenceGrille" ADD CONSTRAINT "CompetenceGrille_grilleId_fkey" FOREIGN KEY ("grilleId") REFERENCES "GrilleEvaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CritereGrille" ADD CONSTRAINT "CritereGrille_competenceId_fkey" FOREIGN KEY ("competenceId") REFERENCES "CompetenceGrille"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EpreuveCertification" ADD CONSTRAINT "EpreuveCertification_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EpreuveCertification" ADD CONSTRAINT "EpreuveCertification_grilleId_fkey" FOREIGN KEY ("grilleId") REFERENCES "GrilleEvaluation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassageEpreuve" ADD CONSTRAINT "PassageEpreuve_epreuveId_fkey" FOREIGN KEY ("epreuveId") REFERENCES "EpreuveCertification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassageEpreuve" ADD CONSTRAINT "PassageEpreuve_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassageJure" ADD CONSTRAINT "PassageJure_passageId_fkey" FOREIGN KEY ("passageId") REFERENCES "PassageEpreuve"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassageJure" ADD CONSTRAINT "PassageJure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotePassage" ADD CONSTRAINT "NotePassage_passageId_fkey" FOREIGN KEY ("passageId") REFERENCES "PassageEpreuve"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotePassage" ADD CONSTRAINT "NotePassage_parId_fkey" FOREIGN KEY ("parId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
