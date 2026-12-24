-- AlterTable
ALTER TABLE "TraitementVideo" ADD COLUMN     "ancienneCle" TEXT,
ADD COLUMN     "tentatives" INTEGER NOT NULL DEFAULT 0;

