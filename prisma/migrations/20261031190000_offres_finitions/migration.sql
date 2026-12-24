-- Finitions de la vente des offres, additives : message et bouton après l'achat, archivage des offres et des tags,
-- période d'essai des formules d'abonnement. Aucune donnée à reprendre (toutes les colonnes sont facultatives).

-- Après l'achat (page de bienvenue, e-mail d'accès) et archivage de l'offre
ALTER TABLE "Offre" ADD COLUMN "merciMessage" TEXT,
ADD COLUMN "merciBoutonLibelle" TEXT,
ADD COLUMN "merciBoutonUrl" TEXT,
ADD COLUMN "archiveeLe" TIMESTAMP(3);

-- Archivage du tag (retiré des sélecteurs de l'admin)
ALTER TABLE "Tag" ADD COLUMN "archiveLe" TIMESTAMP(3);

-- Jours d'essai d'une formule mensuelle ou annuelle
ALTER TABLE "Formule" ADD COLUMN "essaiJours" INTEGER;
