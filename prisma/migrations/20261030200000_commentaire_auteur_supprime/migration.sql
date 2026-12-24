-- Un élève qui supprime son compte laisse ses questions sous les leçons, anonymes (« Ancien élève »), avec les réponses
ALTER TABLE "Commentaire" DROP CONSTRAINT "Commentaire_userId_fkey";
ALTER TABLE "Commentaire" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Commentaire" ADD CONSTRAINT "Commentaire_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
