-- Fonctions allumées ou coupées depuis l'admin (additive) : vide, chaque fonction garde sa valeur par défaut
-- (lib/fonctions-base.ts : Lives coupée, Qualiopi allumée)
ALTER TABLE "Reglages" ADD COLUMN "fonctions" JSONB;
