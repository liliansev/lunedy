-- Plusieurs formules de vente par tag (paiement unique, en plusieurs fois, abonnement) : table "Offre".
CREATE TABLE "Offre" (
    "id" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "formule" TEXT NOT NULL,
    "mode" "ModeVente" NOT NULL,
    "prixCentimes" INTEGER NOT NULL,
    "nbEcheances" INTEGER,
    "stripePrixId" TEXT NOT NULL,
    "stripeLienId" TEXT NOT NULL,
    "lienPaiement" TEXT NOT NULL,
    "enVente" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offre_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Offre_stripePrixId_key" ON "Offre"("stripePrixId");
CREATE UNIQUE INDEX "Offre_stripeLienId_key" ON "Offre"("stripeLienId");
CREATE UNIQUE INDEX "Offre_tagId_formule_key" ON "Offre"("tagId", "formule");

ALTER TABLE "Offre" ADD CONSTRAINT "Offre_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- La vente d'un tag (un seul prix jusqu'ici) devient sa première formule.
INSERT INTO "Offre" ("id", "tagId", "formule", "mode", "prixCentimes", "nbEcheances", "stripePrixId", "stripeLienId", "lienPaiement", "enVente", "createdAt", "updatedAt")
SELECT
    'off' || substr(md5(random()::text || "id"), 1, 22),
    "id",
    "modeVente"::text || '-' || "prixCentimes" || '-' || COALESCE("nbEcheances", 0),
    "modeVente",
    "prixCentimes",
    "nbEcheances",
    "stripePrixId",
    "stripeLienId",
    "lienPaiement",
    "enVente",
    "updatedAt",
    CURRENT_TIMESTAMP
FROM "Tag"
WHERE "stripeLienId" IS NOT NULL AND "stripePrixId" IS NOT NULL AND "lienPaiement" IS NOT NULL
  AND "modeVente" IS NOT NULL AND "prixCentimes" IS NOT NULL;

-- Les anciennes colonnes de vente du tag restent une version de plus (retour arrière possible du déploiement), sans
-- plus être lues ; à supprimer dans une migration suivante.
