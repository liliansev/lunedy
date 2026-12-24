-- Groupe d'accès « Lives » : l'accès aux lives, à donner à un élève (« Gérer les accès ») ou à mettre dans une offre,
-- avec une durée. Créé une fois, s'il n'existe pas déjà (clé ou nom) ; couleur : la première teinte libre, sinon bleu.
INSERT INTO "Tag" ("id", "cle", "nom", "couleur", "lives", "createdAt", "updatedAt")
SELECT
  'groupe_lives',
  'lives',
  'Lives',
  COALESCE(
    (SELECT c FROM unnest(enum_range(NULL::"CouleurTag")) AS c WHERE c NOT IN (SELECT "couleur" FROM "Tag") LIMIT 1),
    'BLEU'::"CouleurTag"
  ),
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Tag" WHERE "cle" = 'lives' OR "nom" = 'Lives');
