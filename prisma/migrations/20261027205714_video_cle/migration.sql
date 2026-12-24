-- Renomme le champ vidéo : les vidéos sont sur Cloudflare R2, plus sur Bunny
ALTER TABLE "Lecon" RENAME COLUMN "videoBunnyId" TO "videoCle";
