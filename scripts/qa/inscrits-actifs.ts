// Vérifie la règle de l'inscrit actif (lib/inscrits-actifs-regle.ts) sur une base neuve, effacée à la fin :
//   ESSAI_POSTGRES_URL=postgresql://utilisateur@127.0.0.1:5432/postgres pnpm exec tsx scripts/qa/inscrits-actifs.ts
// Un inscrit fictif par situation, le mois observé est mars 2026. PostgreSQL de cette machine seulement. Sortie 1 au
// premier écart constaté, après avoir déroulé tous les cas.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { dateParis } from "../../lib/heure-paris";
import { type LigneInscrit, parametresDuMois, REQUETE_INSCRITS } from "../../lib/inscrits-actifs-regle";

const MOIS = "2026-03";

type Cas = { id: string; dit: string; attendu: string | null; motifs?: string; role?: string; email?: string; sql: string[] };

const acces = (u: string, debut: string, { fin = null, tag = "g1", ref = null }: { fin?: string | null; tag?: string; ref?: string | null } = {}) =>
  `insert into "Acces" (id, "userId", "tagId", origine, debut, fin, reference, "updatedAt") values (gen_random_uuid(), '${u}', '${tag}', 'MANUEL', '${debut}', ${fin ? `'${fin}'` : "null"}, ${ref ? `'${ref}'` : "null"}, now())`;
const visite = (u: string, jour: string, f = "f1") => `insert into "VisiteFormation" values ('${u}', '${f}', '${jour}')`;
const terminee = (u: string, le: string, lecons = ["l1", "l2"]) =>
  `insert into "Progression" ("userId", "leconId", statut, "termineeLe", "createdAt", "updatedAt") select '${u}', x, 'TERMINEE', '${le}', '${le}', now() from unnest(array['${lecons.join("','")}']) x`;
const inscrit = (u: string, statut: string, { session = "s1", sortie = null }: { session?: string; sortie?: string | null } = {}) =>
  `insert into "Inscription" (id, "sessionId", "userId", statut, "sortieLe", "updatedAt") values ('i-${u}-${session}', '${session}', '${u}', '${statut}', ${sortie ? `'${sortie}'` : "null"}, now())`;
const signe = (u: string, le: string, session = "s1") =>
  `insert into "SignatureEmargement" ("creneauId", "inscriptionId", trace, empreinte, "signeLe") values ('c-${session}', 'i-${u}-${session}', 'x', 'x', '${le}')`;
const quiz = (u: string, le: string) =>
  `insert into "TentativeQuiz" (id, "userId", "leconId", score, reussie, reponses, "createdAt") values (gen_random_uuid(), '${u}', 'l2', 80, true, '{}', '${le}')`;
const depot = (u: string, le: string) =>
  `insert into "DepotAtelier" (id, "userId", "leconId", "createdAt", "updatedAt") values (gen_random_uuid(), '${u}', 'l1', '${le}', now())`;
const live = (u: string, l = "v-mars") => `insert into "PresenceLive" ("evenementId", "userId", source) values ('${l}', '${u}', 'ADMIN')`;

const CAS: Cas[] = [
  { id: "suit", dit: "ouvre une leçon dans le mois", attendu: "ACTIF", motifs: "LECON", sql: [acces("suit", "2026-01-10"), visite("suit", "2026-03-12")] },
  {
    id: "deux",
    dit: "suit deux formations : compté une seule fois",
    attendu: "ACTIF",
    motifs: "LECON",
    sql: [acces("deux", "2026-01-10"), acces("deux", "2026-01-10", { tag: "g2" }), visite("deux", "2026-03-12"), visite("deux", "2026-03-13", "f2")],
  },
  { id: "pause", dit: "a commencé, rien ce mois-ci", attendu: "INACTIF", sql: [acces("pause", "2026-01-10"), visite("pause", "2026-02-27")] },
  { id: "fantome", dit: "n'est jamais venu", attendu: "JAMAIS_VENU", sql: [acces("fantome", "2026-01-10")] },
  { id: "avenir", dit: "commence le mois suivant", attendu: "A_VENIR", sql: [acces("avenir", "2026-04-02")] },
  {
    id: "relit",
    dit: "a tout terminé en février et relit une leçon",
    attendu: "ANCIEN",
    sql: [acces("relit", "2026-01-10"), terminee("relit", "2026-02-20 10:00"), visite("relit", "2026-03-05")],
  },
  {
    id: "finit",
    dit: "termine dans le mois",
    attendu: "ACTIF",
    motifs: "LECON",
    sql: [acces("finit", "2026-01-10"), terminee("finit", "2026-03-20 10:00"), visite("finit", "2026-03-20")],
  },
  {
    id: "revient",
    dit: "a terminé, puis repasse un quiz",
    attendu: "ACTIF",
    motifs: "QUIZ",
    sql: [acces("revient", "2026-01-10"), terminee("revient", "2026-02-20 10:00"), quiz("revient", "2026-03-05 10:00")],
  },
  {
    id: "enchaine",
    dit: "a terminé une formation et en suit une autre",
    attendu: "ACTIF",
    motifs: "LECON",
    sql: [
      acces("enchaine", "2026-01-10"),
      acces("enchaine", "2026-01-10", { tag: "g2" }),
      terminee("enchaine", "2026-02-20 10:00"),
      visite("enchaine", "2026-03-05", "f2"),
    ],
  },
  {
    id: "expire",
    dit: "accès terminé en février, sans avoir fini",
    attendu: "ANCIEN",
    sql: [acces("expire", "2026-01-10", { fin: "2026-02-15 22:59:59" }), visite("expire", "2026-02-01")],
  },
  {
    id: "expiremars",
    dit: "ouvre une leçon, puis son accès se termine dans le mois",
    attendu: "ACTIF",
    motifs: "LECON",
    sql: [acces("expiremars", "2026-01-10", { fin: "2026-03-15 22:59:59" }), visite("expiremars", "2026-03-10")],
  },
  {
    id: "signe",
    dit: "signe une feuille de présence",
    attendu: "ACTIF",
    motifs: "EMARGEMENT",
    sql: [inscrit("signe", "EN_COURS"), signe("signe", "2026-03-18 08:00")],
  },
  {
    id: "abandon",
    dit: "a quitté la formation et relit une leçon",
    attendu: "ABANDON",
    sql: [acces("abandon", "2026-01-10"), inscrit("abandon", "ABANDON", { sortie: "2026-02-10" }), visite("abandon", "2026-03-05")],
  },
  {
    id: "abandonrevient",
    dit: "a quitté la formation, puis assiste à un live",
    attendu: "ACTIF",
    motifs: "LIVE",
    sql: [inscrit("abandonrevient", "ABANDON", { sortie: "2026-02-10" }), live("abandonrevient")],
  },
  {
    id: "session",
    dit: "session terminée, accès encore ouvert, relit une leçon",
    attendu: "ANCIEN",
    sql: [acces("session", "2026-01-10"), inscrit("session", "TERMINEE", { session: "s0" }), visite("session", "2026-03-05")],
  },
  {
    id: "sortie",
    dit: "a terminé avant la fin de sa session, relit une leçon",
    attendu: "ANCIEN",
    sql: [acces("sortie", "2026-01-10"), inscrit("sortie", "TERMINEE", { sortie: "2026-02-20" }), visite("sortie", "2026-03-05")],
  },
  {
    id: "oubliee",
    dit: "session finie jamais clôturée, leçons pas finies, continue",
    attendu: "ACTIF",
    motifs: "LECON",
    sql: [acces("oubliee", "2026-01-10"), inscrit("oubliee", "EN_COURS", { session: "s0" }), visite("oubliee", "2026-03-05")],
  },
  { id: "sessionavenir", dit: "session du mois suivant", attendu: "A_VENIR", sql: [inscrit("sessionavenir", "INSCRIT", { session: "s2" })] },
  { id: "depot", dit: "dépose un livrable", attendu: "ACTIF", motifs: "LIVRABLE", sql: [acces("depot", "2026-01-10"), depot("depot", "2026-03-31 21:30")] },
  // 31 mars, 22 h 30 en temps universel : déjà le 1er avril à Paris
  {
    id: "minuit",
    dit: "dépose un livrable après minuit, heure de Paris",
    attendu: "JAMAIS_VENU",
    sql: [acces("minuit", "2026-01-10"), depot("minuit", "2026-03-31 22:30")],
  },
  { id: "livefevrier", dit: "live du mois précédent", attendu: "INACTIF", sql: [acces("livefevrier", "2026-01-10"), live("livefevrier", "v-fevrier")] },
  {
    id: "jury",
    dit: "passe devant le jury",
    attendu: "ACTIF",
    motifs: "JURY",
    sql: [
      inscrit("jury", "EN_COURS"),
      `insert into "PassageEpreuve" (id, "epreuveId", "inscriptionId", debut, "candidatSigneLe", "updatedAt") values ('p1', 'ep', 'i-jury-s1', '2026-03-25 09:00', '2026-03-25 10:00', now())`,
    ],
  },
  {
    id: "jurypresque",
    dit: "passage planifié, pas encore passé",
    attendu: "JAMAIS_VENU",
    sql: [
      inscrit("jurypresque", "EN_COURS"),
      `insert into "PassageEpreuve" (id, "epreuveId", "inscriptionId", debut, "updatedAt") values ('p2', 'ep', 'i-jurypresque-s1', '2026-03-25 09:00', now())`,
    ],
  },
  { id: "admin", dit: "administration", attendu: null, role: "ADMIN", sql: [acces("admin", "2026-01-10"), visite("admin", "2026-03-12")] },
  { id: "formateur", dit: "formateur", attendu: null, role: "FORMATEUR", sql: [acces("formateur", "2026-01-10"), visite("formateur", "2026-03-12")] },
  {
    id: "apercu",
    dit: "compte d'aperçu",
    attendu: null,
    email: "apercu-1@apercu.invalid",
    sql: [acces("apercu", "2026-01-10"), visite("apercu", "2026-03-12")],
  },
  { id: "test", dit: "élève de test", attendu: null, sql: [acces("test", "2026-01-10", { ref: "eleve-test:g1" }), visite("test", "2026-03-12")] },
  { id: "compte", dit: "compte sans formation", attendu: null, sql: [] },
];

const DECOR = [
  ...["f1", "f2"].map((f) => `insert into "Formation" (id, slug, titre, statut, "updatedAt") values ('${f}', '${f}', '${f}', 'PUBLIEE', now())`),
  `insert into "Module" (id, "formationId", titre, position, optionnel, "updatedAt") values
     ('m1', 'f1', 'm1', 0, false, now()), ('m2', 'f2', 'm2', 0, false, now()), ('bonus', 'f1', 'bonus', 1, true, now())`,
  `insert into "Lecon" (id, "moduleId", slug, titre, type, statut, position, "updatedAt") values
     ('l1', 'm1', 'l1', 'l1', 'ATELIER', 'PUBLIEE', 0, now()), ('l2', 'm1', 'l2', 'l2', 'QUIZ', 'PUBLIEE', 1, now()),
     ('l3', 'm1', 'l3', 'l3', 'TEXTE', 'BROUILLON', 2, now()), ('l4', 'm1', 'l4', 'l4', 'JALON', 'PUBLIEE', 3, now()),
     ('l5', 'bonus', 'l5', 'l5', 'TEXTE', 'PUBLIEE', 0, now()), ('l6', 'm2', 'l6', 'l6', 'TEXTE', 'PUBLIEE', 0, now())`,
  `insert into "Tag" (id, cle, nom, couleur, "updatedAt") values ('g1', 'g1', 'g1', 'BLEU', now()), ('g2', 'g2', 'g2', 'BLEU', now())`,
  `insert into "_FormationToTag" values ('f1', 'g1'), ('f2', 'g2')`,
  `insert into "SessionFormation" (id, "formationId", nom, debut, fin, "updatedAt") values
     ('s0', 'f1', 's0', '2026-01-05', '2026-02-15', now()), ('s1', 'f1', 's1', '2026-01-05', '2026-05-30', now()), ('s2', 'f1', 's2', '2026-04-05', '2026-06-30', now())`,
  `insert into "CreneauEmargement" (id, "sessionId", debut, fin) values ('c-s1', 's1', '2026-03-18 08:00', '2026-03-18 11:00')`,
  `insert into "Evenement" (id, titre, debut, fin, "updatedAt") values ('v-mars', 'live', '2026-03-10 17:00', '2026-03-10 18:00', now()), ('v-fevrier', 'live', '2026-02-10 17:00', '2026-02-10 18:00', now())`,
  `insert into "GrilleEvaluation" (id, titre, "certificationIntitule", "updatedAt") values ('gr', 'gr', 'gr', now())`,
  `insert into "EpreuveCertification" (id, "sessionId", "grilleId", "updatedAt") values ('ep', 's1', 'gr', now())`,
];

function serveur() {
  const url = new URL(process.env.ESSAI_POSTGRES_URL ?? "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw new Error(`ESSAI_POSTGRES_URL vise ${url.hostname} : PostgreSQL de cette machine seulement`);
  return url;
}

async function main() {
  const url = serveur();
  const base = `essai_actifs_${randomBytes(4).toString("hex")}`;
  const racine = new Client({ connectionString: url.toString() });
  await racine.connect();
  await racine.query(`create database ${base}`);
  const cible = new URL(url);
  cible.pathname = `/${base}`;
  const c = new Client({ connectionString: cible.toString() });
  let echecs = 0;
  try {
    const m = spawnSync("pnpm", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: cible.toString() }, encoding: "utf8" });
    if (m.status !== 0) throw new Error(`migrations en échec\n${m.stdout}${m.stderr}`);
    await c.connect();
    for (const r of DECOR) await c.query(r);
    for (const cas of CAS) {
      await c.query(`insert into "user" (id, name, email, role, "updatedAt") values ($1, $1, $2, $3::"Role", now())`, [
        cas.id,
        cas.email ?? `${cas.id}@exemple.invalid`,
        cas.role ?? "ELEVE",
      ]);
      for (const r of cas.sql) await c.query(r);
    }
    const { rows } = await c.query<LigneInscrit>(
      REQUETE_INSCRITS,
      parametresDuMois(MOIS, (jour) => dateParis(jour, "00:00")),
    );
    const parId = new Map(rows.map((l) => [l.userId, l]));
    if (parId.size !== rows.length) {
      echecs++;
      console.log("ÉCHEC  un inscrit apparaît deux fois");
    }
    for (const cas of CAS) {
      const l = parId.get(cas.id);
      const ok = (l?.etat ?? null) === cas.attendu && (cas.motifs === undefined || l?.motifs.join() === cas.motifs);
      if (!ok) echecs++;
      console.log(
        `${ok ? "ok    " : "ÉCHEC "} ${cas.dit} : ${cas.attendu ?? "pas compté"}${ok ? "" : ` (obtenu : ${l ? `${l.etat} ${l.motifs.join()}` : "pas compté"})`}`,
      );
    }
  } finally {
    await c.end().catch(() => {});
    await racine.query(`drop database if exists ${base} with (force)`);
    await racine.end();
  }
  console.log(`\n${CAS.length} cas, ${echecs} en échec`);
  if (echecs) process.exitCode = 1;
}

main().catch((erreur) => {
  console.error("[inscrits-actifs] arrêt :", erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
