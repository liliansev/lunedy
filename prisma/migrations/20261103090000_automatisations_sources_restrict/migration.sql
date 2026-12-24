-- Sources leçon et live des automatisations (migration 20261102180000) : ON DELETE CASCADE supprimait en silence une
-- automatisation, avec son historique, quand on supprimait la leçon ou le live qui la déclenche. Désormais la suppression
-- est refusée (RESTRICT) tant qu'une automatisation part d'eux ; l'écran nomme celles à changer d'abord. Aucune donnée
-- touchée : seules les deux clés étrangères sont remplacées.

-- DropForeignKey
ALTER TABLE "Automatisation" DROP CONSTRAINT "Automatisation_leconSourceId_fkey";

-- DropForeignKey
ALTER TABLE "Automatisation" DROP CONSTRAINT "Automatisation_liveSourceId_fkey";

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_leconSourceId_fkey" FOREIGN KEY ("leconSourceId") REFERENCES "Lecon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Automatisation" ADD CONSTRAINT "Automatisation_liveSourceId_fkey" FOREIGN KEY ("liveSourceId") REFERENCES "Evenement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
