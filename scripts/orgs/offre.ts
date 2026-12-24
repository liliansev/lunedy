// Offre hébergée d'un organisme (lib/organisme/offre-hebergee.ts), relue par le serveur dans les 10 s :
//   pnpm exec tsx --conditions=react-server scripts/orgs/offre.ts --slug demo --offre formation|qualiopi
//   pnpm exec tsx --conditions=react-server scripts/orgs/offre.ts            (offre, inscrits actifs et palier de chacun)
// L'offre Formation cache la partie Qualiopi (sessions, émargement, questionnaires, jurys) sans rien effacer : repasser en
// Qualiopi rend tout tel quel, stagiaires et progression compris. Aucun palier dépassé ne bloque quoi que ce soit.
import { parseArgs } from "node:util";
import { estOffreHebergee, OFFRES_HEBERGEES, palierDe } from "../../lib/organisme/offre-hebergee";
import { avecRegistre } from "./commun";

const { values: v } = parseArgs({ options: { slug: { type: "string" }, offre: { type: "string" } } });

async function main() {
  await avecRegistre(async (registre) => {
    if (!v.slug) {
      const { rows } = await registre.query<{ slug: string; plan: string; actifs: number }>(
        "select slug, plan, actifs from organisme where statut <> 'ARCHIVE' order by actifs desc, slug",
      );
      for (const o of rows) {
        const palier = palierDe(o.actifs);
        const offre = estOffreHebergee(o.plan) ? OFFRES_HEBERGEES[o.plan] : `${o.plan} (inconnue)`;
        console.log(`${o.slug.padEnd(20)} ${offre.padEnd(10)} ${String(o.actifs).padStart(6)} actifs  ${palier ? `palier ${palier}` : "sur devis"}`);
      }
      console.log(`${rows.length} organismes, ${rows.reduce((t, o) => t + o.actifs, 0)} inscrits actifs`);
      return;
    }
    const offre = v.offre ?? "";
    if (!estOffreHebergee(offre)) throw new Error("--offre : formation ou qualiopi");
    const { rowCount } = await registre.query("update organisme set plan = $1 where slug = $2", [offre, v.slug]);
    if (!rowCount) throw new Error(`organisme ${v.slug} inconnu`);
    console.log(`${v.slug} : offre ${OFFRES_HEBERGEES[offre]}`);
  });
}

main().catch((erreur) => {
  console.error("[offre] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
