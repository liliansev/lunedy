// Applique les migrations Prisma à la base de chaque organisme du registre (étape « migrate » de l'image multi-organismes,
// Dockerfile, avant la mise en ligne) :
//   REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… pnpm exec tsx --conditions=react-server scripts/orgs/migrer-tout.ts [--slug demo]
// Une base à la fois. Tous sauf les organismes archivés. Échec d'un organisme ACTIF : il passe
// MIGRATION_ECHEC (le serveur lui répond 503 dans les 10 s, les autres continuent) ; succès d'un organisme en
// MIGRATION_ECHEC : il revient ACTIF. Code de sortie 1 (mise en ligne arrêtée) si le registre est injoignable ou si
// aucune base n'a pu être migrée ; sinon 0, les échecs restant visibles au registre et dans ce journal.
// Les migrations doivent rester additives (ajout de colonnes facultatives, de tables) : pendant le déploiement,
// l'ancienne version sert encore les bases déjà migrées.
import { parseArgs } from "node:util";
import { avecRegistre, ecrireStatut, lireOrganismes, migrerBase } from "./commun";

const { values: v } = parseArgs({ options: { slug: { type: "string" } } });

async function main() {
  const bilan = await avecRegistre(async (registre) => {
    const organismes = (await lireOrganismes(registre, v.slug)).filter((o) => o.statut !== "ARCHIVE");
    if (!organismes.length) {
      console.log("[migrations] aucun organisme à migrer");
      return { reussis: 0, echoues: 0, total: 0 };
    }
    let reussis = 0;
    let echoues = 0;
    for (const o of organismes) {
      const debut = Date.now();
      const { ok, sortie } = await migrerBase(o.urlBase);
      const duree = `${((Date.now() - debut) / 1000).toFixed(1)} s`;
      if (ok) {
        reussis++;
        const appliquees = sortie.match(/(\d+) migrations? (?:found|to apply)/)?.[0] ?? "à jour";
        console.log(`[migrations] ${o.slug} : réussi (${appliquees}, ${duree})`);
        // Seul un échec de migration se lève ici ; un statut changé entre-temps (suspendu à la main) est gardé
        if (o.statut === "MIGRATION_ECHEC" && (await ecrireStatut(registre, o.id, "ACTIF", "MIGRATION_ECHEC")))
          console.log(`[migrations] ${o.slug} : de nouveau ACTIF`);
      } else {
        echoues++;
        console.error(`[migrations] ${o.slug} : ÉCHEC (${duree})\n${sortie.trim().split("\n").slice(-15).join("\n")}`);
        // Seul un organisme ACTIF passe MIGRATION_ECHEC : un suspendu le reste (sinon une migration réussie le
        // remettrait ACTIF), et un statut changé entre-temps n'est pas écrasé
        if (o.statut === "ACTIF" && (await ecrireStatut(registre, o.id, "MIGRATION_ECHEC", "ACTIF")))
          console.error(`[migrations] ${o.slug} : passé MIGRATION_ECHEC (503 jusqu'à une migration réussie)`);
      }
    }
    return { reussis, echoues, total: organismes.length };
  });
  console.log(`[migrations] ${bilan.reussis} réussie(s), ${bilan.echoues} en échec, sur ${bilan.total}`);
  if (bilan.total && !bilan.reussis) process.exit(1);
}

main().catch((erreur) => {
  console.error("[migrations] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
