-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "cle" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Tag_cle_key" ON "Tag"("cle");

