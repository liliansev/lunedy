// Remplit une installation multi-organismes LOCALE de fausses données, pour le test de charge (scripts/charge/README.md).
//   PG_ADMIN_URL=postgresql://postgres@127.0.0.1:5455/postgres REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… \
//   pnpm exec tsx --conditions=react-server scripts/charge/semer.ts [--organismes 50] [--apprenants 5000]
// Refuse tout serveur Postgres qui n'est pas sur cette machine. Chaque organisme reçoit sa base (`lms_org_charge_NN`),
// son rôle et ses hôtes (`charge-NN.localhost`) ; les bases du même nom sont effacées puis refaites. Toutes les adresses
// finissent en `.invalid` : l'application ne leur envoie jamais rien.
//
// Tailles inégales, comme dans la vraie vie : un organisme porte 20 % des apprenants, deux en portent 8 %, cinq 4 %,
// douze 2 %, le reste se partage la fin. Chaque apprenant a un profil tiré de son rang (rang modulo 10) :
//   0 à 5  suit sa formation (leçons ouvertes ces dernières semaines)
//   6 et 7 inscrit, jamais venu
//   8      a fini sa formation il y a plus d'un mois et vient encore relire
//   9      est venu, puis plus rien depuis trois mois
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { Client } from "pg";
import { avecRegistre, ecrireOrganisme, migrerBase } from "../orgs/commun";

const { values: v } = parseArgs({ options: { organismes: { type: "string", default: "50" }, apprenants: { type: "string", default: "5000" } } });
const NB_ORGANISMES = Number(v.organismes);
const NB_APPRENANTS = Number(v.apprenants);
if (!(NB_ORGANISMES >= 1 && NB_ORGANISMES <= 500) || !(NB_APPRENANTS >= NB_ORGANISMES))
  throw new Error("--organismes (1 à 500) et --apprenants (au moins un par organisme)");

const LOCAUX = new Set(["127.0.0.1", "localhost", "[::1]"]);
function local(nom: string) {
  const url = new URL(process.env[nom] ?? "");
  if (!LOCAUX.has(url.hostname)) throw new Error(`${nom} : Postgres de cette machine seulement (reçu ${url.hostname})`);
  return url;
}
const admin = local("PG_ADMIN_URL");
local("REGISTRE_DATABASE_URL");

const MODELE = "charge_modele";
const vers = (base: string, role?: string) => {
  const u = new URL(admin.toString());
  u.pathname = `/${base}`;
  if (role) {
    u.username = role;
    u.password = role;
  }
  return u.toString();
};
async function avec<T>(url: string, travail: (c: Client) => Promise<T>) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return await travail(c);
  } finally {
    await c.end();
  }
}

export function tailles(organismes: number, apprenants: number) {
  const parts = Array.from<unknown, number>({ length: organismes }, (_, i) => (i === 0 ? 20 : i < 3 ? 8 : i < 8 ? 4 : i < 20 ? 2 : 0));
  const reserve = parts.reduce((t, p) => t + p, 0);
  const restants = parts.filter((p) => p === 0).length;
  const poids = parts.map((p) => p || (100 - reserve) / Math.max(restants, 1));
  const total = poids.reduce((t, p) => t + p, 0);
  const n = poids.map((p) => Math.max(1, Math.floor((p / total) * apprenants)));
  n[0] += apprenants - n.reduce((t, x) => t + x, 0);
  return n;
}

// Données d'un organisme. Les noms et les titres portent son slug : le test de charge vérifie ainsi, sur chaque page
// reçue, qu'aucun autre organisme n'y paraît.
const REMPLIR = (slug: string, n: number) => `
set client_min_messages = warning;
insert into "Reglages" (id, contact, organisme, fonctions, "updatedAt") values
  ('unique', 'contact@${slug}.invalid', '{"raisonSociale":"Organisme ${slug}"}', '{"lives":true,"qualiopi":true}', now());
insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
  values ('admin', 'Admin ${slug}', 'admin@${slug}.invalid', true, 'ADMIN', now() - interval '400 days', now());
insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
  select 'f' || i, 'Formateur ' || i || ' ${slug}', 'formateur' || i || '@${slug}.invalid', true, 'FORMATEUR', now() - interval '390 days', now()
  from generate_series(1, 3) i;
insert into "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
  select 'e' || i, 'Apprenant ' || i || ' ${slug}', 'apprenant' || i || '@${slug}.invalid', i % 10 not in (6, 7), 'ELEVE',
         now() - (120 + i % 200) * interval '1 day', now()
  from generate_series(1, ${n}) i;

insert into "Formation" (id, slug, titre, description, statut, "publieeLe", position, "updatedAt")
  select 'fo' || f, 'formation-' || f, 'Formation ' || f || ' ${slug}', 'Programme fictif du test de charge.', 'PUBLIEE', now() - interval '400 days', f, now()
  from generate_series(1, 4) f;
insert into "Module" (id, "formationId", titre, position, "updatedAt")
  select 'm' || f || '-' || m, 'fo' || f, 'Module ' || m || ' · Thème ' || m, m, now() from generate_series(1, 4) f, generate_series(1, 8) m;
insert into "Lecon" (id, "moduleId", slug, titre, type, statut, "publieeLe", position, "contenuMd", "updatedAt")
  select 'l' || f || '-' || ((m - 1) * 8 + l), 'm' || f || '-' || m, 'lecon-' || m || '-' || l, 'Leçon ' || m || '.' || l, 'TEXTE', 'PUBLIEE',
         now() - interval '400 days', l, repeat('Paragraphe fictif du test de charge, avec **du gras** et une [adresse](https://exemple.invalid). ' || E'\\n\\n', 30), now()
  from generate_series(1, 4) f, generate_series(1, 8) m, generate_series(1, 8) l;
insert into "Tag" (id, cle, nom, couleur, lives, "updatedAt")
  select 't' || f, 'groupe-' || f, 'Groupe ' || f || ' ${slug}', (enum_range(null::"CouleurTag"))[1 + f % 6], f = 1, now() from generate_series(1, 4) f;
insert into "_FormationToTag" ("A", "B") select 'fo' || f, 't' || f from generate_series(1, 4) f;
insert into "Acces" (id, "userId", "tagId", origine, reference, debut, "createdAt", "updatedAt")
  select 'a' || i, 'e' || i, 't' || (1 + i % 4), 'MANUEL', 'charge:' || i, u."createdAt", u."createdAt", now()
  from generate_series(1, ${n}) i join "user" u on u.id = 'e' || i;

-- Leçons terminées : une par jour ou presque pour qui suit, toutes pour qui a fini, huit pour qui a disparu
insert into "Progression" ("userId", "leconId", statut, "positionSecondes", "termineeLe", "createdAt", "updatedAt")
  select 'e' || i, 'l' || (1 + i % 4) || '-' || l, 'TERMINEE', 0, q.fin, q.fin, q.fin
  from generate_series(1, ${n}) i
  cross join lateral generate_series(1, case when i % 10 < 6 then 10 + i % 40 when i % 10 = 8 then 64 when i % 10 = 9 then 8 else 0 end) l
  cross join lateral (select now() - (case when i % 10 < 6 then (10 + i % 40) - l when i % 10 = 8 then 45 + (64 - l) else 95 + (8 - l) end) * interval '1 day' - interval '2 hours' as fin) q;
-- Présence : les jours des leçons terminées, et la relecture de ces dernières semaines pour qui a fini
insert into "VisiteJour" ("userId", jour) select distinct "userId", ("termineeLe" at time zone 'UTC' at time zone 'Europe/Paris')::date from "Progression";
insert into "VisiteJour" ("userId", jour)
  select 'e' || i, (now() at time zone 'Europe/Paris')::date - d from generate_series(1, ${n}) i, generate_series(0, 20, 5) d where i % 10 = 8 on conflict do nothing;
insert into "VisiteFormation" ("userId", "formationId", jour)
  select distinct p."userId", m."formationId", (p."termineeLe" at time zone 'UTC' at time zone 'Europe/Paris')::date
  from "Progression" p join "Lecon" l on l.id = p."leconId" join "Module" m on m.id = l."moduleId";
insert into "VisiteFormation" ("userId", "formationId", jour)
  select 'e' || i, 'fo' || (1 + i % 4), (now() at time zone 'Europe/Paris')::date - d from generate_series(1, ${n}) i, generate_series(0, 20, 5) d where i % 10 = 8 on conflict do nothing;
insert into "Activite" (id, "userId", type, details, "createdAt")
  select 'ac' || i || '-' || k, 'e' || i, 'lecon.terminee', '{"leconId":"l1-1"}', now() - (k * 3) * interval '1 day' from generate_series(1, ${n}) i, generate_series(1, 15) k;
insert into "Commentaire" (id, "leconId", "userId", texte, "createdAt", "updatedAt")
  select 'c' || i, 'l' || (1 + i % 4) || '-' || (1 + i % 9), 'e' || i, 'Question fictive ' || i || ' ${slug}', now() - (i % 60) * interval '1 day', now()
  from generate_series(1, ${n}) i where i % 5 = 0;

-- Sessions de formation de 15 stagiaires, dix demi-journées émargées
insert into "SessionFormation" (id, "formationId", nom, debut, fin, modalite, "dureeHeures", "updatedAt")
  select 's' || s, 'fo' || (1 + s % 4), 'Session ' || s || ' ${slug}', now() - interval '110 days', now() + interval '30 days', 'DISTANCIEL', 35, now()
  from generate_series(0, 4 * (${n} / 60) + 3) s;
insert into "FormateurSession" ("sessionId", "userId") select 's' || s, 'f' || (1 + s % 3) from generate_series(0, 4 * (${n} / 60) + 3) s;
insert into "Inscription" (id, "sessionId", "userId", statut, "entreeLe", "sortieLe", "updatedAt")
  select 'i' || i, 's' || (i / 60 * 4 + i % 4), 'e' || i, (case when i % 10 = 8 then 'TERMINEE' when i % 10 = 9 then 'ABANDON' when i % 10 in (6, 7) then 'INSCRIT' else 'EN_COURS' end)::"StatutInscription",
         now() - interval '100 days', case when i % 10 = 8 then now() - interval '40 days' when i % 10 = 9 then now() - interval '80 days' end, now()
  from generate_series(1, ${n}) i;
insert into "CreneauEmargement" (id, "sessionId", debut, fin)
  select 'cr' || s || '-' || k, 's' || s, now() - (28 - k * 3) * interval '1 day', now() - (28 - k * 3) * interval '1 day' + interval '3 hours'
  from generate_series(0, 4 * (${n} / 60) + 3) s, generate_series(1, 10) k;
insert into "SignatureEmargement" ("creneauId", "inscriptionId", trace, empreinte, "signeLe")
  select 'cr' || (i / 60 * 4 + i % 4) || '-' || k, 'i' || i, 'data:image/png;base64,' || repeat('A', 2000), md5(i || '-' || k), now() - (28 - k * 3) * interval '1 day'
  from generate_series(1, ${n}) i, generate_series(1, 9) k where i % 10 < 6;
insert into "Evenement" (id, titre, debut, fin, "updatedAt")
  select 'ev' || k, 'Live ' || k || ' ${slug}', now() + (k * 7 - 60) * interval '1 day', now() + (k * 7 - 60) * interval '1 day' + interval '1 hour', now() from generate_series(1, 14) k;
insert into "PresenceLive" ("evenementId", "userId", source)
  select 'ev' || k, 'e' || i, (enum_range(null::"SourcePresence"))[1] from generate_series(1, ${n}) i, generate_series(1, 8) k where i % 10 < 6 and i % 4 = 0;

-- Une session ouverte par compte : le jeton est connu, le test de charge signe lui-même les cookies
insert into session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
  select 'se-' || id, now() + interval '30 days', 'charge-' || id || '-${slug}', now(), now(), id from "user";
analyze;`;

async function main() {
  const debut = Date.now();
  const nbs = tailles(NB_ORGANISMES, NB_APPRENANTS);
  await avec(admin.toString(), async (c) => {
    await c.query(`drop database if exists ${MODELE}`);
    if (!(await c.query("select 1 from pg_roles where rolname = $1", [MODELE])).rowCount) await c.query(`create role ${MODELE} login password '${MODELE}'`);
    await c.query(`create database ${MODELE}`);
  });
  // Schéma de la base modèle : au rôle du modèle, pour le rendre ensuite d'un coup au rôle de chaque organisme
  await avec(vers(MODELE), (c) => c.query(`grant all on schema public to ${MODELE}`));
  const { ok, sortie } = await migrerBase(vers(MODELE, MODELE));
  if (!ok) throw new Error(`migrations en échec :\n${sortie}`);
  await avecRegistre(async (registre) => {
    for (const [k, n] of nbs.entries()) {
      const slug = `charge-${String(k + 1).padStart(2, "0")}`;
      const base = `lms_org_${slug.replaceAll("-", "_")}`;
      await avec(admin.toString(), async (c) => {
        await c.query(`drop database if exists ${base} with (force)`);
        if (!(await c.query("select 1 from pg_roles where rolname = $1", [base])).rowCount) await c.query(`create role ${base} login password '${base}'`);
        await c.query(`create database ${base} template ${MODELE}`);
        await c.query(`revoke connect on database ${base} from public`);
        await c.query(`grant connect on database ${base} to ${base}`);
      });
      await avec(vers(base), async (c) => {
        await c.query(`reassign owned by ${MODELE} to ${base}`);
        await c.query(`grant all on schema public to ${base}`);
      });
      await avec(vers(base, base), (c) => c.query(REMPLIR(slug, n)));
      await ecrireOrganisme(registre, {
        id: (await registre.query<{ id: string }>("select id from organisme where slug = $1", [slug])).rows[0]?.id ?? randomUUID(),
        slug,
        nom: `Organisme ${slug}`,
        statut: "ACTIF",
        urlBase: vers(base, base),
        marque: { MARQUE_NOM: `Organisme ${slug}`, MARQUE_CONTACT: `contact@${slug}.invalid` },
        services: { resend: { cle: "re_charge_locale", expediteur: `Organisme <contact@${slug}.invalid>` } },
        hotes: [`${slug}.localhost`],
      });
      // Taille connue du registre avant le premier comptage : la répartition entre processus s'en sert (deploy/image/repartir.mjs)
      await registre.query("update organisme set actifs = $1 where slug = $2", [Math.round(n * 0.6), slug]);
      console.log(`[semer] ${slug} : ${n} apprenants`);
    }
  });
  console.log(`[semer] ${NB_ORGANISMES} organismes, ${nbs.reduce((t, x) => t + x, 0)} apprenants, ${Math.round((Date.now() - debut) / 1000)} s`);
}

main().catch((erreur) => {
  console.error("[semer] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
