// Change le statut d'un organisme du registre (relu par le serveur dans les 10 s) :
//   pnpm exec tsx --conditions=react-server scripts/orgs/statut.ts --slug demo --statut ACTIF|SUSPENDU|ARCHIVE|EN_CREATION
//   pnpm exec tsx --conditions=react-server scripts/orgs/statut.ts            (liste les organismes et ce qui leur manque)
// ACTIF est refusé tant qu'il manque l'envoi d'e-mails, l'adresse de contact ou un hôte (manquesActivation), et depuis
// MIGRATION_ECHEC (le retour passe par migrer-tout.ts) ; les migrations sont appliquées avant d'activer. Un
// organisme suspendu ou archivé répond 404 sur ses hôtes, ses tâches de fond s'arrêtent ; ses données restent.
import { parseArgs } from "node:util";
import { avecRegistre, ecrireStatut, lireOrganismes, manquesActivation, migrerBase, STATUTS, type Statut } from "./commun";

const { values: v } = parseArgs({ options: { slug: { type: "string" }, statut: { type: "string" } } });

async function main() {
  await avecRegistre(async (registre) => {
    if (!v.slug) {
      for (const o of await lireOrganismes(registre)) {
        const manques = manquesActivation(o);
        console.log(`${o.slug.padEnd(20)} ${o.statut.padEnd(16)} ${o.hotes.join(", ")}${manques.length ? `\n  manque : ${manques.join(" ; ")}` : ""}`);
      }
      return;
    }
    const statut = v.statut as Statut;
    if (!STATUTS.includes(statut) || statut === "MIGRATION_ECHEC") throw new Error(`--statut : ${STATUTS.filter((s) => s !== "MIGRATION_ECHEC").join(", ")}`);
    const [o] = await lireOrganismes(registre, v.slug);
    if (!o) throw new Error(`organisme ${v.slug} inconnu`);
    if (statut === "ACTIF") {
      const manques = manquesActivation(o);
      if (manques.length) throw new Error(`${o.slug} ne peut pas être activé :\n  - ${manques.join("\n  - ")}`);
      if (o.statut === "MIGRATION_ECHEC")
        throw new Error(`${o.slug} : migration en échec, relancer scripts/orgs/migrer-tout.ts --slug ${o.slug} (il le remet ACTIF)`);
      // Jamais servi sur une base en retard : migrations appliquées avant d'activer
      const migration = await migrerBase(o.urlBase);
      if (!migration.ok) throw new Error(`${o.slug} : migrations en échec, statut inchangé\n${migration.sortie.trim().split("\n").slice(-10).join("\n")}`);
    }
    if (!(await ecrireStatut(registre, o.id, statut, o.statut))) throw new Error(`${o.slug} a changé de statut entre-temps : rien écrit`);
    console.log(`${o.slug} : ${o.statut} → ${statut}`);
  });
}

main().catch((erreur) => {
  console.error("[statut] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
