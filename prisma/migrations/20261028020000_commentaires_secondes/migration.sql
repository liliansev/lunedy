-- AlterTable
ALTER TABLE "Commentaire" ADD COLUMN     "secondes" INTEGER;

-- CreateIndex
CREATE INDEX "Commentaire_parentId_idx" ON "Commentaire"("parentId");

