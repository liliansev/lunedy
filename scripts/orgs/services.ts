// Règle les services d'un organisme du registre (clés chiffrées dans `organisme.config`) :
//   SERVICES_JSON='{"resend":{"cle":"re_…","expediteur":"Organisme <contact@organisme.fr>"}}' \
//   pnpm exec tsx --conditions=react-server scripts/orgs/services.ts --slug demo
// Les valeurs passent par l'environnement, jamais par la ligne de commande (visible dans la liste des processus).
// Fusion clé par clé avec l'existant ; `null` retire un service. `{"automatisation":{"cle":"…"}}` range l'empreinte de
// la clé de l'API d'accès, jamais la clé. Rien n'est affiché des valeurs. Relu par le serveur dans les 10 s.
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { Client } from "pg";
import { chiffrer, dechiffrer } from "../../lib/organisme/chiffrement";
import { servicesSchema } from "../../lib/organisme/services";
import { jsonEnv } from "./commun";

const { values: v } = parseArgs({ options: { slug: { type: "string" } } });
if (!v.slug) throw new Error("--slug est obligatoire");
const entree = jsonEnv("SERVICES_JSON");

async function main() {
  const registre = new Client({ connectionString: process.env.REGISTRE_DATABASE_URL });
  await registre.connect();
  try {
    await registre.query("begin");
    const { rows } = await registre.query<{ id: string; config: string | null }>("select id, config from organisme where slug = $1 for update", [v.slug]);
    if (!rows[0]) throw new Error(`organisme ${v.slug} inconnu`);
    const services = (rows[0].config ? JSON.parse(dechiffrer(rows[0].config)) : {}) as Record<string, unknown>;
    for (const [cle, valeur] of Object.entries(entree)) {
      if (valeur === null) delete services[cle];
      else if (cle === "automatisation") {
        const brute = (valeur as { cle?: string }).cle;
        if (!brute || brute.length < 32) throw new Error("automatisation.cle : 32 caractères au moins");
        services.automatisation = { empreinte: createHash("sha256").update(brute).digest("hex") };
      } else services[cle] = valeur;
    }
    const verifies = servicesSchema.strict().safeParse(services);
    if (!verifies.success)
      throw new Error(`services invalides, rien écrit : ${verifies.error.issues.map((i) => `${i.path.join(".") || "racine"} (${i.message})`).join(" ; ")}`);
    await registre.query("update organisme set config = $1, modifie_le = now() where id = $2", [chiffrer(JSON.stringify(services)), rows[0].id]);
    await registre.query("commit");
    console.log(`${v.slug} : services ${Object.keys(services).join(", ") || "aucun"}`);
  } catch (erreur) {
    await registre.query("rollback").catch(() => {});
    throw erreur;
  } finally {
    await registre.end();
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
