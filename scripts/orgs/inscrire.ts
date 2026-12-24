// Inscrit (ou met à jour) un organisme au registre, sans créer sa base :
//   pnpm exec tsx --conditions=react-server scripts/orgs/inscrire.ts
//   --slug demo --nom "Organisme démo" --base postgresql://… --hotes demo.exemple.fr,alias.exemple.fr [--statut ACTIF]
// Applique d'abord scripts/orgs/registre.sql (idempotent). Le premier hôte est le principal. Besoin de
// REGISTRE_DATABASE_URL et REGISTRE_CLE_CHIFFREMENT. La création complète (base, rôle, migrations, premier admin)
// viendra dans scripts/orgs/creer.ts.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Client } from "pg";
import { chiffrer } from "../../lib/organisme/chiffrement";

const { values: v } = parseArgs({
  options: {
    slug: { type: "string" },
    nom: { type: "string" },
    base: { type: "string" },
    hotes: { type: "string" },
    statut: { type: "string", default: "ACTIF" },
  },
});
if (!v.slug || !v.nom || !v.base || !v.hotes) throw new Error("--slug, --nom, --base et --hotes sont obligatoires");
const base = v.base;
const hotes = v.hotes
  .split(",")
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

async function main() {
  const registre = new Client({ connectionString: process.env.REGISTRE_DATABASE_URL });
  await registre.connect();
  try {
    await registre.query(readFileSync(join(process.cwd(), "scripts/orgs/registre.sql"), "utf8"));
    await registre.query("begin");
    const { rows } = await registre.query<{ id: string }>(
      `insert into organisme (id, slug, nom, statut, url_base) values ($1, $2, $3, $4, $5)
     on conflict (slug) do update set nom = excluded.nom, statut = excluded.statut, url_base = excluded.url_base, modifie_le = now()
     returning id`,
      [randomUUID(), v.slug, v.nom, v.statut, chiffrer(base)],
    );
    const id = rows[0].id;
    await registre.query("delete from organisme_hote where organisme_id = $1", [id]);
    for (const [i, hote] of hotes.entries())
      await registre.query("insert into organisme_hote (hote, organisme_id, principal) values ($1, $2, $3)", [hote, id, i === 0]);
    await registre.query("commit");
    console.log(`${v.slug} inscrit (${id}) : ${hotes.join(", ")}`);
  } catch (erreur) {
    await registre.query("rollback").catch(() => {});
    throw erreur;
  } finally {
    await registre.end();
  }
}

main().catch((erreur) => {
  console.error(erreur);
  process.exit(1);
});
