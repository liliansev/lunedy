-- Profil de l'élève imprimé sur ses attestations (additive) : entreprise et adresse postale, facultatives
ALTER TABLE "user" ADD COLUMN "societe" TEXT;
ALTER TABLE "user" ADD COLUMN "adressePostale" TEXT;
ALTER TABLE "user" ADD COLUMN "profilConfirmeLe" TIMESTAMP(3);

-- Reprise de ce que l'élève avait saisi sur sa dernière attestation (avant : champs de « Mes documents »)
UPDATE "user" u
SET "societe" = NULLIF(d.contenu -> 'eleve' ->> 'societe', ''),
    "adressePostale" = NULLIF(d.contenu -> 'eleve' ->> 'adresse', '')
FROM (
  SELECT DISTINCT ON ("userId") "userId", contenu
  FROM "AttestationEleve"
  ORDER BY "userId", "emiseLe" DESC
) d
WHERE d."userId" = u.id;
