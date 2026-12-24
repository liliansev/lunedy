-- Qui a supprimé un commentaire : un élève ne rétablit que ce qu'il a supprimé lui-même (R-ELE-6)
ALTER TABLE "Commentaire" ADD COLUMN "supprimeParId" TEXT;
