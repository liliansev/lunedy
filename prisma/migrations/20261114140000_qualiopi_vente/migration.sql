CREATE TYPE "TypeStagiaire" AS ENUM ('SALARIE', 'APPRENTI', 'DEMANDEUR_EMPLOI', 'PARTICULIER', 'AUTRE');

ALTER TYPE "Role" ADD VALUE 'FORMATEUR';

ALTER TABLE "CreneauEmargement" ADD COLUMN     "formateurSigneParId" TEXT;

ALTER TABLE "Inscription" ADD COLUMN     "conventionEditeeLe" TIMESTAMP(3),
ADD COLUMN     "convocationEnvoyeeLe" TIMESTAMP(3),
ADD COLUMN     "entrepriseAdresse" TEXT,
ADD COLUMN     "entrepriseContact" TEXT,
ADD COLUMN     "entrepriseSiret" TEXT,
ADD COLUMN     "tarifCentimes" INTEGER,
ADD COLUMN     "typeStagiaire" "TypeStagiaire";

ALTER TABLE "SessionFormation" ADD COLUMN     "horaires" TEXT,
ADD COLUMN     "lienVisio" TEXT;

CREATE TABLE "_SessionFormateurs" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_SessionFormateurs_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE INDEX "_SessionFormateurs_B_index" ON "_SessionFormateurs"("B");

ALTER TABLE "CreneauEmargement" ADD CONSTRAINT "CreneauEmargement_formateurSigneParId_fkey" FOREIGN KEY ("formateurSigneParId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "_SessionFormateurs" ADD CONSTRAINT "_SessionFormateurs_A_fkey" FOREIGN KEY ("A") REFERENCES "SessionFormation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_SessionFormateurs" ADD CONSTRAINT "_SessionFormateurs_B_fkey" FOREIGN KEY ("B") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
