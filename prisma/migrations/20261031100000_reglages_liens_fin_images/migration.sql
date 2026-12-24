-- AlterEnum
ALTER TYPE "ModeVente" ADD VALUE 'ECHEANCES';

-- AlterTable
ALTER TABLE "Acces" ADD COLUMN     "echeancesFinPrevue" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Formation" ADD COLUMN     "messageFin" TEXT;

-- AlterTable
ALTER TABLE "Module" ADD COLUMN     "messageFin" TEXT;

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "nbEcheances" INTEGER;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "enchainementAuto" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifCommentaires" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "Reglages" (
    "id" TEXT NOT NULL DEFAULT 'unique',
    "contact" TEXT,
    "expediteurNom" TEXT,
    "expediteurEmail" TEXT,
    "aideMd" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reglages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LienNavigation" (
    "id" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LienNavigation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageFin" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "moduleId" TEXT,
    "formationId" TEXT,
    "envoyeLe" TIMESTAMP(3),
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageFin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImageCommentaire" (
    "id" TEXT NOT NULL,
    "commentaireId" TEXT,
    "userId" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "largeur" INTEGER,
    "hauteur" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImageCommentaire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Suggestion" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "texte" TEXT NOT NULL,
    "traiteeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Suggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_LienNavigationToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_LienNavigationToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "LienNavigation_position_idx" ON "LienNavigation"("position");

-- CreateIndex
CREATE UNIQUE INDEX "MessageFin_userId_moduleId_key" ON "MessageFin"("userId", "moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "MessageFin_userId_formationId_key" ON "MessageFin"("userId", "formationId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageCommentaire_cle_key" ON "ImageCommentaire"("cle");

-- CreateIndex
CREATE INDEX "ImageCommentaire_commentaireId_idx" ON "ImageCommentaire"("commentaireId");

-- CreateIndex
CREATE INDEX "ImageCommentaire_userId_createdAt_idx" ON "ImageCommentaire"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Suggestion_createdAt_idx" ON "Suggestion"("createdAt");

-- CreateIndex
CREATE INDEX "_LienNavigationToTag_B_index" ON "_LienNavigationToTag"("B");

-- AddForeignKey
ALTER TABLE "MessageFin" ADD CONSTRAINT "MessageFin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageFin" ADD CONSTRAINT "MessageFin_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageFin" ADD CONSTRAINT "MessageFin_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageCommentaire" ADD CONSTRAINT "ImageCommentaire_commentaireId_fkey" FOREIGN KEY ("commentaireId") REFERENCES "Commentaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageCommentaire" ADD CONSTRAINT "ImageCommentaire_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LienNavigationToTag" ADD CONSTRAINT "_LienNavigationToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "LienNavigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LienNavigationToTag" ADD CONSTRAINT "_LienNavigationToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

