-- Fin des inscriptions et nombre de places d'une offre (un tag), et sa page de vente dans le LMS.
ALTER TABLE "Tag" ADD COLUMN "venteFin" TIMESTAMP(3),
ADD COLUMN "placesMax" INTEGER;

CREATE TABLE "Vitrine" (
    "id" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "accroche" TEXT,
    "presentation" TEXT,
    "debut" TIMESTAMP(3),
    "fin" TIMESTAMP(3),
    "publiee" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vitrine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Vitrine_tagId_key" ON "Vitrine"("tagId");
CREATE UNIQUE INDEX "Vitrine_slug_key" ON "Vitrine"("slug");

ALTER TABLE "Vitrine" ADD CONSTRAINT "Vitrine_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
