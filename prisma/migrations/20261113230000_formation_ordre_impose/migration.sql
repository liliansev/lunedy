-- Leçons dans l'ordre (2026-11-13) : actif par défaut, pour toutes les formations existantes aussi
ALTER TABLE "Formation" ADD COLUMN "ordreImpose" BOOLEAN NOT NULL DEFAULT true;
