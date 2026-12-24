-- Accès aux lives par groupe d'accès, et durée des accès donnés par une offre (additif : rien n'est repris).
ALTER TABLE "Tag" ADD COLUMN "lives" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "DureeOffre" (
    "offreId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "jours" INTEGER NOT NULL,

    CONSTRAINT "DureeOffre_pkey" PRIMARY KEY ("offreId","tagId")
);

CREATE INDEX "DureeOffre_tagId_idx" ON "DureeOffre"("tagId");

ALTER TABLE "DureeOffre" ADD CONSTRAINT "DureeOffre_offreId_fkey" FOREIGN KEY ("offreId") REFERENCES "Offre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DureeOffre" ADD CONSTRAINT "DureeOffre_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
