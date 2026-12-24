-- Module optionnel (bonus) : additive, faux pour tous les modules existants.
ALTER TABLE "Module" ADD COLUMN "optionnel" BOOLEAN NOT NULL DEFAULT false;
