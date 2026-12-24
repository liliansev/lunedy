-- Pack Qualiopi (branche claude/qualiopi, 2026-11-14) : migration additive seulement.

CREATE TYPE "ModaliteSession" AS ENUM ('DISTANCIEL', 'PRESENTIEL', 'MIXTE');

CREATE TYPE "StatutInscription" AS ENUM ('INSCRIT', 'EN_COURS', 'TERMINEE', 'ABANDON');

CREATE TYPE "Financement" AS ENUM ('CPF', 'OPCO', 'FRANCE_TRAVAIL', 'ENTREPRISE', 'PERSONNEL', 'AUTRE');

CREATE TYPE "TypeQuestionnaire" AS ENUM ('BESOINS', 'EVALUATION', 'SATISFACTION_CHAUD', 'SATISFACTION_FROID');

CREATE TYPE "MomentReponse" AS ENUM ('UNIQUE', 'ENTREE', 'SORTIE');

CREATE TYPE "StatutReclamation" AS ENUM ('OUVERTE', 'EN_COURS', 'TRAITEE');

CREATE TYPE "StatutAmelioration" AS ENUM ('A_FAIRE', 'EN_COURS', 'FAITE');

ALTER TABLE "Formation" ADD COLUMN     "fiche" JSONB;

ALTER TABLE "Reglages" ADD COLUMN     "indicateursPublics" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "livretMd" TEXT,
ADD COLUMN     "organisme" JSONB,
ADD COLUMN     "reglementMd" TEXT;

CREATE TABLE "SessionFormation" (
    "id" TEXT NOT NULL,
    "formationId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "debut" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "modalite" "ModaliteSession" NOT NULL DEFAULT 'DISTANCIEL',
    "lieu" TEXT,
    "dureeHeures" DOUBLE PRECISION,
    "formateurNom" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionFormation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Inscription" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "statut" "StatutInscription" NOT NULL DEFAULT 'INSCRIT',
    "financement" "Financement" NOT NULL DEFAULT 'PERSONNEL',
    "numeroDossier" TEXT,
    "entreprise" TEXT,
    "entreeLe" TIMESTAMP(3),
    "sortieLe" TIMESTAMP(3),
    "motifSortie" TEXT,
    "besoinsAdaptation" TEXT,
    "heuresRealisees" DOUBLE PRECISION,
    "reglementAccepteLe" TIMESTAMP(3),
    "froidEnvoyeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Questionnaire" (
    "id" TEXT NOT NULL,
    "formationId" TEXT,
    "type" "TypeQuestionnaire" NOT NULL,
    "titre" TEXT NOT NULL,
    "introduction" TEXT,
    "questions" JSONB NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Questionnaire_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReponseQuestionnaire" (
    "id" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "moment" "MomentReponse" NOT NULL DEFAULT 'UNIQUE',
    "reponses" JSONB NOT NULL,
    "score" DOUBLE PRECISION,
    "note" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReponseQuestionnaire_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CreneauEmargement" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "debut" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "intitule" TEXT,
    "evenementId" TEXT,
    "formateurNom" TEXT,
    "formateurTrace" TEXT,
    "formateurSigneLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreneauEmargement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SignatureEmargement" (
    "creneauId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "trace" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "empreinte" TEXT NOT NULL,
    "signeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignatureEmargement_pkey" PRIMARY KEY ("creneauId","inscriptionId")
);

CREATE TABLE "TempsLecon" (
    "userId" TEXT NOT NULL,
    "leconId" TEXT NOT NULL,
    "jour" DATE NOT NULL,
    "secondes" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TempsLecon_pkey" PRIMARY KEY ("userId","leconId","jour")
);

CREATE TABLE "Reclamation" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "sessionId" TEXT,
    "origine" TEXT NOT NULL DEFAULT 'stagiaire',
    "nom" TEXT NOT NULL,
    "email" TEXT,
    "objet" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "statut" "StatutReclamation" NOT NULL DEFAULT 'OUVERTE',
    "reponse" TEXT,
    "traiteeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reclamation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ActionAmelioration" (
    "id" TEXT NOT NULL,
    "origine" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "statut" "StatutAmelioration" NOT NULL DEFAULT 'A_FAIRE',
    "echeance" TIMESTAMP(3),
    "realiseeLe" TIMESTAMP(3),
    "reclamationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActionAmelioration_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SessionFormation_formationId_debut_idx" ON "SessionFormation"("formationId", "debut");

CREATE INDEX "Inscription_userId_idx" ON "Inscription"("userId");

CREATE UNIQUE INDEX "Inscription_sessionId_userId_key" ON "Inscription"("sessionId", "userId");

CREATE INDEX "Questionnaire_type_formationId_idx" ON "Questionnaire"("type", "formationId");

CREATE UNIQUE INDEX "ReponseQuestionnaire_questionnaireId_inscriptionId_moment_key" ON "ReponseQuestionnaire"("questionnaireId", "inscriptionId", "moment");

CREATE INDEX "CreneauEmargement_sessionId_debut_idx" ON "CreneauEmargement"("sessionId", "debut");

CREATE INDEX "TempsLecon_leconId_idx" ON "TempsLecon"("leconId");

CREATE INDEX "TempsLecon_userId_jour_idx" ON "TempsLecon"("userId", "jour");

CREATE INDEX "Reclamation_statut_createdAt_idx" ON "Reclamation"("statut", "createdAt");

ALTER TABLE "SessionFormation" ADD CONSTRAINT "SessionFormation_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Inscription" ADD CONSTRAINT "Inscription_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Inscription" ADD CONSTRAINT "Inscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Questionnaire" ADD CONSTRAINT "Questionnaire_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReponseQuestionnaire" ADD CONSTRAINT "ReponseQuestionnaire_questionnaireId_fkey" FOREIGN KEY ("questionnaireId") REFERENCES "Questionnaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReponseQuestionnaire" ADD CONSTRAINT "ReponseQuestionnaire_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CreneauEmargement" ADD CONSTRAINT "CreneauEmargement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CreneauEmargement" ADD CONSTRAINT "CreneauEmargement_evenementId_fkey" FOREIGN KEY ("evenementId") REFERENCES "Evenement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SignatureEmargement" ADD CONSTRAINT "SignatureEmargement_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "CreneauEmargement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SignatureEmargement" ADD CONSTRAINT "SignatureEmargement_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TempsLecon" ADD CONSTRAINT "TempsLecon_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TempsLecon" ADD CONSTRAINT "TempsLecon_leconId_fkey" FOREIGN KEY ("leconId") REFERENCES "Lecon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Reclamation" ADD CONSTRAINT "Reclamation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Reclamation" ADD CONSTRAINT "Reclamation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SessionFormation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ActionAmelioration" ADD CONSTRAINT "ActionAmelioration_reclamationId_fkey" FOREIGN KEY ("reclamationId") REFERENCES "Reclamation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
