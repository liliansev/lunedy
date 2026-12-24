-- Barème réglable par grille : échelle de notes, règle de décision, mot employé (vide : 0 / 1 / 2, toutes les compétences)
ALTER TABLE "GrilleEvaluation" ADD COLUMN "bareme" JSONB;

-- Les notes suivent l'échelle de la grille ; la base ne garde que les bornes communes
ALTER TABLE "NotePassage" DROP CONSTRAINT "NotePassage_valeur_check";
ALTER TABLE "NotePassage" ADD CONSTRAINT "NotePassage_valeur_check" CHECK ("valeur" IS NULL OR "valeur" BETWEEN 0 AND 20);
