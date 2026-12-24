// Inscrit au registre une installation existante (organisme unique déjà en ligne, sa base et ses clés), pour qu'un
// serveur multi-organismes la serve à son tour, sans copier de données :
//   REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… pnpm exec tsx --conditions=react-server \
//     scripts/orgs/importer-existant.ts --slug demo --env-fichier /chemin/app.env [--nom "…"] [--hotes a.fr,b.fr]
//     [--prefixe-r2 ""] [--url-base-variable DATABASE_URL]
// Lu dans le fichier d'environnement de l'installation (jamais affiché) : sa base (DATABASE_URL), son adresse
// (BETTER_AUTH_URL, hôte principal par défaut), son secret (BETTER_AUTH_SECRET, gardé : sessions et liens déjà envoyés
// restent valides), son envoi (RESEND_API_KEY, EMAIL_FROM), Vimeo (VIMEO_TOKEN), la clé de l'API d'accès
// (AUTOMATION_API_KEY, rangée en empreinte), ses plafonds d'e-mails (EMAIL_*_PAR_JOUR) et sa marque (MARQUE_*, FONCTION_*).
// Ses fichiers R2 gardent leur place : `--prefixe-r2` (vide par défaut, celui d'une installation de production) est le
// préfixe sous R2_PREFIXE du serveur multi-organismes, dans le même espace R2 (R2_BUCKET doit être le même).
// Pas repris : Stripe en clé directe (STRIPE_SECRET_KEY) ; le serveur multi-organismes passe par Connect, et relier un
// compte Stripe existant demande la liaison OAuth de Connect (pas encore faite) : ventes à recréer sur le compte relié.
// Le Lab et Circle (FONCTION_LAB, FONCTION_CIRCLE) sont propres à l'organisme unique : jamais repris.
// Statut : ACTIF si rien ne manque et que les migrations passent, sinon EN_CREATION. Relançable (mise à jour).
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parse } from "dotenv";
import { CLES_MARQUE } from "../../lib/marque-base";
import { avecRegistre, ecrireOrganisme, ecrireStatut, hotesDe, lireOrganismes, manquesActivation, migrerBase, SLUG } from "./commun";

const { values: v } = parseArgs({
  options: {
    slug: { type: "string" },
    nom: { type: "string" },
    hotes: { type: "string" },
    "env-fichier": { type: "string" },
    "prefixe-r2": { type: "string", default: "" },
    "url-base-variable": { type: "string", default: "DATABASE_URL" },
  },
});

async function main() {
  if (!v.slug || !SLUG.test(v.slug)) throw new Error("--slug obligatoire : minuscules, chiffres et tirets");
  if (!v["env-fichier"]) throw new Error("--env-fichier est obligatoire");
  const e = parse(readFileSync(v["env-fichier"], "utf8"));
  const urlBase = e[v["url-base-variable"]]?.trim();
  if (!urlBase) throw new Error(`${v["url-base-variable"]} absente du fichier`);
  const adresse = e.BETTER_AUTH_URL?.trim() ? new URL(e.BETTER_AUTH_URL.trim()) : null;
  const hotes = v.hotes ? hotesDe(v.hotes) : adresse ? [adresse.hostname.toLowerCase()] : [];
  const prefixe = v["prefixe-r2"] ?? "";
  if (prefixe && !/^[a-z0-9][a-z0-9/_-]*\/$/.test(prefixe)) throw new Error("--prefixe-r2 : vide, ou un chemin qui finit par « / »");
  if (e.R2_BUCKET && process.env.R2_BUCKET && e.R2_BUCKET !== process.env.R2_BUCKET)
    console.warn(`[import] attention : l'installation range ses fichiers dans un autre espace R2 que ce serveur ; ses fichiers ne seront pas lus`);
  if (e.R2_PREFIXE?.trim()) console.warn(`[import] l'installation a R2_PREFIXE non vide : passez-le dans --prefixe-r2 si le serveur a un R2_PREFIXE vide`);

  const marque: Record<string, string> = {};
  for (const cle of CLES_MARQUE) {
    if (cle === "BETTER_AUTH_URL" || cle === "EMAIL_FROM" || cle === "FONCTION_LAB" || cle === "FONCTION_CIRCLE") continue;
    if (e[cle]?.trim()) marque[cle] = e[cle].trim();
  }
  const services: Record<string, unknown> = { prefixeR2: prefixe };
  if (e.BETTER_AUTH_SECRET?.trim()) services.secret = e.BETTER_AUTH_SECRET.trim();
  if (e.RESEND_API_KEY?.trim() && e.EMAIL_FROM?.trim()) services.resend = { cle: e.RESEND_API_KEY.trim(), expediteur: e.EMAIL_FROM.trim() };
  if (e.VIMEO_TOKEN?.trim()) services.vimeo = { jeton: e.VIMEO_TOKEN.trim() };
  if (e.AUTOMATION_API_KEY?.trim()) services.automatisation = { empreinte: createHash("sha256").update(e.AUTOMATION_API_KEY.trim()).digest("hex") };
  const quotas = Object.fromEntries(
    (
      [
        ["facultatifs", "EMAIL_FACULTATIFS_PAR_JOUR"],
        ["rappels", "EMAIL_RAPPELS_PAR_JOUR"],
        ["relances", "EMAIL_RELANCES_PAR_JOUR"],
      ] as const
    )
      .filter(([, cle]) => Number(e[cle]) > 0)
      .map(([nom, cle]) => [nom, Math.floor(Number(e[cle]))]),
  );
  if (Object.keys(quotas).length) services.quotas = quotas;
  if (e.STRIPE_SECRET_KEY?.trim()) console.warn("[import] Stripe en clé directe non repris : relier le compte par Connect depuis /admin/reglages");

  await avecRegistre(async (registre) => {
    const [existant] = await lireOrganismes(registre, v.slug);
    const nom = v.nom?.trim() || marque.MARQUE_NOM || existant?.nom || v.slug!;
    const id = await ecrireOrganisme(registre, {
      id: existant?.id ?? randomUUID(),
      slug: v.slug!,
      nom,
      // Organisme suspendu, archivé ou en échec de migration : son statut ne bouge pas (pas de réouverture implicite)
      statut: existant && !["ACTIF", "EN_CREATION"].includes(existant.statut) ? existant.statut : existant?.statut === "ACTIF" ? "ACTIF" : "EN_CREATION",
      urlBase,
      marque: { ...marque, MARQUE_NOM: nom },
      services: { ...(existant?.services ?? {}), ...services },
      hotes,
    });
    console.log(`[import] ${v.slug} inscrit : ${hotes.join(", ")} ; services : ${Object.keys(services).join(", ")}`);
    const migration = await migrerBase(urlBase);
    if (!migration.ok) {
      console.error(migration.sortie.trim().split("\n").slice(-15).join("\n"));
      throw new Error(`${v.slug} : migrations en échec, statut inchangé`);
    }
    if (existant && !["ACTIF", "EN_CREATION"].includes(existant.statut)) {
      console.warn(`[import] ${v.slug} mis à jour, statut ${existant.statut} gardé (scripts/orgs/statut.ts pour le changer)`);
      return;
    }
    const manques = manquesActivation({ services, marque, hotes });
    if (manques.length) {
      if (existant?.statut === "ACTIF") {
        console.warn(`[import] ${v.slug} reste ACTIF, mais il lui manque :\n  - ${manques.join("\n  - ")}`);
        return;
      }
      console.warn(`[import] ${v.slug} reste EN_CREATION :\n  - ${manques.join("\n  - ")}`);
      return;
    }
    if (existant?.statut !== "ACTIF") await ecrireStatut(registre, id, "ACTIF", "EN_CREATION");
    console.log(`[import] ${v.slug} : ACTIF`);
  });
}

main().catch((erreur) => {
  console.error("[import] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
