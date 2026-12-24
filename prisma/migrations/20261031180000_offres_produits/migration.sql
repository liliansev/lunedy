-- Une offre (ce que l'élève achète) donne un ou plusieurs tags et porte la vente que portaient les tags : vitrine,
-- formules de paiement, fin des inscriptions, places, produit Stripe. Le tag reste l'ensemble d'accès. L'ancienne table
-- "Offre" (formules d'un tag) devient "Formule", rattachée à l'offre ; un accès retient l'offre qui l'a donné.
-- Par-dessus 20261031150000, 20261031160000 et 20261031170000, jamais déployées en production : la table "Vitrine" et les
-- colonnes venteFin et placesMax du tag, nées dans cette série, disparaissent. Les anciennes colonnes de vente du tag
-- (20261030170000 : stripeProduitId, prix, lien) restent une version de plus, sans plus être lues.

-- 1. Les formules d'un tag deviennent la table "Formule", contraintes et index aux noms attendus par Prisma (le nom
--    "Offre" se libère pour la nouvelle table).
ALTER TABLE "Offre" RENAME TO "Formule";
ALTER TABLE "Formule" RENAME CONSTRAINT "Offre_pkey" TO "Formule_pkey";
ALTER INDEX "Offre_stripePrixId_key" RENAME TO "Formule_stripePrixId_key";
ALTER INDEX "Offre_stripeLienId_key" RENAME TO "Formule_stripeLienId_key";
ALTER TABLE "Formule" DROP CONSTRAINT "Offre_tagId_fkey";
DROP INDEX "Offre_tagId_formule_key";

-- 2. Offres, et les tags qu'elles donnent (relation implicite de Prisma : A = offre, B = tag)
CREATE TABLE "Offre" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "accroche" TEXT,
    "presentation" TEXT,
    "debut" TIMESTAMP(3),
    "fin" TIMESTAMP(3),
    "publiee" BOOLEAN NOT NULL DEFAULT false,
    "venteFin" TIMESTAMP(3),
    "placesMax" INTEGER,
    "stripeProduitId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offre_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Offre_nom_key" ON "Offre"("nom");
CREATE UNIQUE INDEX "Offre_slug_key" ON "Offre"("slug");
CREATE UNIQUE INDEX "Offre_stripeProduitId_key" ON "Offre"("stripeProduitId");

CREATE TABLE "_OffreToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_OffreToTag_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE INDEX "_OffreToTag_B_index" ON "_OffreToTag"("B");

ALTER TABLE "_OffreToTag" ADD CONSTRAINT "_OffreToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Offre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_OffreToTag" ADD CONSTRAINT "_OffreToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Reprise : une offre pour chaque tag qui a une formule ou une vitrine. Son identifiant se tire de celui du tag
--    ('ofr' + md5), pour la retrouver dans les étapes suivantes. Nom : le titre de la vitrine, sinon le nom du tag ;
--    adresse : celle de la vitrine, sinon la clé du tag ; un doublon (nom à la casse près, adresse) prend un suffixe.
WITH sources AS (
    SELECT
        t."id" AS "tagId",
        t."cle",
        t."createdAt",
        COALESCE(NULLIF(btrim(v."titre"), ''), t."nom") AS "nom",
        COALESCE(v."slug", t."cle") AS "slug",
        v."accroche",
        v."presentation",
        v."debut",
        v."fin",
        COALESCE(v."publiee", false) AS "publiee",
        t."venteFin",
        t."placesMax",
        t."stripeProduitId"
    FROM "Tag" t
    LEFT JOIN "Vitrine" v ON v."tagId" = t."id"
    WHERE v."id" IS NOT NULL OR EXISTS (SELECT 1 FROM "Formule" f WHERE f."tagId" = t."id")
),
numerotees AS (
    SELECT
        s.*,
        row_number() OVER (PARTITION BY lower(s."nom") ORDER BY s."createdAt", s."tagId") AS "rangNom",
        row_number() OVER (PARTITION BY s."slug" ORDER BY s."createdAt", s."tagId") AS "rangSlug"
    FROM sources s
)
INSERT INTO "Offre" ("id", "nom", "slug", "accroche", "presentation", "debut", "fin", "publiee", "venteFin", "placesMax", "stripeProduitId", "createdAt", "updatedAt")
SELECT
    'ofr' || substr(md5(n."tagId"), 1, 22),
    CASE WHEN n."rangNom" = 1 THEN n."nom" ELSE n."nom" || ' (' || n."cle" || ')' END,
    CASE WHEN n."rangSlug" = 1 THEN n."slug" ELSE left(n."slug", 55) || '-' || n."rangSlug" END,
    n."accroche",
    n."presentation",
    n."debut",
    n."fin",
    n."publiee",
    n."venteFin",
    n."placesMax",
    n."stripeProduitId",
    n."createdAt",
    CURRENT_TIMESTAMP
FROM numerotees n;

INSERT INTO "_OffreToTag" ("A", "B")
SELECT o."id", t."id"
FROM "Tag" t
JOIN "Offre" o ON o."id" = 'ofr' || substr(md5(t."id"), 1, 22);

-- 4. Formules rattachées à l'offre de leur tag
ALTER TABLE "Formule" ADD COLUMN "offreId" TEXT;
UPDATE "Formule" SET "offreId" = 'ofr' || substr(md5("tagId"), 1, 22);
ALTER TABLE "Formule" ALTER COLUMN "offreId" SET NOT NULL;
ALTER TABLE "Formule" DROP COLUMN "tagId";

CREATE UNIQUE INDEX "Formule_offreId_formule_key" ON "Formule"("offreId", "formule");
ALTER TABLE "Formule" ADD CONSTRAINT "Formule_offreId_fkey" FOREIGN KEY ("offreId") REFERENCES "Offre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 5. Accès : l'offre qui les a donnés (achats par lien de paiement, référence = session Stripe cs_…). Un abonnement à une
--    offre paie un accès par tag : abonnementStripeId n'est plus unique.
ALTER TABLE "Acces" ADD COLUMN "offreId" TEXT;
UPDATE "Acces" a
SET "offreId" = o."id"
FROM "Offre" o
WHERE o."id" = 'ofr' || substr(md5(a."tagId"), 1, 22)
  AND a."reference" LIKE 'cs\_%';

DROP INDEX "Acces_abonnementStripeId_key";
CREATE INDEX "Acces_abonnementStripeId_idx" ON "Acces"("abonnementStripeId");
CREATE INDEX "Acces_offreId_idx" ON "Acces"("offreId");
ALTER TABLE "Acces" ADD CONSTRAINT "Acces_offreId_fkey" FOREIGN KEY ("offreId") REFERENCES "Offre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 6. Ce que l'offre reprend au tag : vitrine, fin des inscriptions et places
DROP TABLE "Vitrine";
ALTER TABLE "Tag" DROP COLUMN "venteFin",
DROP COLUMN "placesMax";
