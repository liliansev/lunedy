import "server-only";
import { periode } from "@/components/admin/qualiopi/sessions/format";
import type { TypeLecon } from "@/generated/prisma/enums";
import { DOMAINE_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";
import { idOrganisme } from "@/lib/organisme/contexte";
import { plier } from "@/lib/plier";

// Recherche de l'administration (palette ⌘K de la barre latérale et de la barre haute) : élèves (nom ou adresse),
// sessions (nom, formation), formations, leçons (titre, avec leur formation et leur module) et offres. Comme la recherche de l'élève
// (lib/recherche.ts) : lecture puis filtrage en mémoire, insensible à la casse et aux accents (les extensions unaccent
// et pg_trgm ne sont pas installées). Le catalogue tient en quelques centaines de lignes ; les élèves (quelques
// centaines, quelques milliers au plus) se lisent par leurs seuls nom et adresse. Index gardé quelques secondes : la
// palette cherche à chaque pause de frappe.

export type GenreAdmin = "eleve" | "session" | "formation" | "lecon" | "offre";
export type ResultatAdmin = {
  cle: string;
  genre: GenreAdmin;
  href: string;
  titre: string;
  // Où est le résultat, ou ce qu'il est : adresse d'un élève, « Formation · Module » d'une leçon, état d'une formation
  detail: string | null;
  typeLecon: TypeLecon | null;
  brouillon: boolean;
};

const PAR_GENRE = 5;
const INDEX_DUREE_MS = 10_000;

type Entree = ResultatAdmin & { cherche: string };
// Un index par organisme : jamais les élèves d'un organisme chez un autre
const g = globalThis as unknown as { __indexRechercheAdmin?: Map<string, { date: number; entrees: Entree[] }> };
const indexParOrganisme = (g.__indexRechercheAdmin ??= new Map<string, { date: number; entrees: Entree[] }>());

async function construireIndex(): Promise<Entree[]> {
  const [eleves, formations, offres, sessions] = await Promise.all([
    prisma.user.findMany({
      where: { role: "ELEVE", NOT: { email: { endsWith: DOMAINE_APERCU } } },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.formation.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        titre: true,
        statut: true,
        modules: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            titre: true,
            lecons: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true, type: true, statut: true } },
          },
        },
      },
    }),
    prisma.offre.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, nom: true, archiveeLe: true } }),
    fonctionActive("qualiopi").then((active) =>
      active
        ? prisma.sessionFormation.findMany({
            orderBy: { debut: "desc" },
            select: { id: true, nom: true, debut: true, fin: true, formation: { select: { titre: true } } },
          })
        : [],
    ),
  ]);
  const entrees: Entree[] = [];
  for (const e of eleves)
    entrees.push({
      cle: `eleve:${e.id}`,
      genre: "eleve",
      href: `/admin/eleves/${e.id}`,
      titre: e.name,
      detail: e.email,
      typeLecon: null,
      brouillon: false,
      cherche: plier(`${e.name} ${e.email}`),
    });
  for (const x of sessions)
    entrees.push({
      cle: `session:${x.id}`,
      genre: "session",
      href: `/admin/sessions/${x.id}`,
      titre: x.nom,
      detail: `${periode(x.debut, x.fin)} · ${x.formation.titre}`,
      typeLecon: null,
      brouillon: false,
      cherche: plier(`${x.nom} ${x.formation.titre}`),
    });
  for (const f of formations) {
    entrees.push({
      cle: `formation:${f.id}`,
      genre: "formation",
      href: `/admin/formations/${f.id}`,
      titre: f.titre,
      detail: f.statut === "PUBLIEE" ? "Publiée" : "Brouillon",
      typeLecon: null,
      brouillon: f.statut !== "PUBLIEE",
      cherche: plier(f.titre),
    });
    for (const m of f.modules)
      for (const l of m.lecons)
        entrees.push({
          cle: `lecon:${l.id}`,
          genre: "lecon",
          href: `/admin/formations/${f.id}/lecons/${l.id}`,
          titre: l.titre,
          detail: `${f.titre} · ${m.titre}`,
          typeLecon: l.type,
          brouillon: l.statut !== "PUBLIEE",
          cherche: plier(l.titre),
        });
  }
  for (const o of offres)
    entrees.push({
      cle: `offre:${o.id}`,
      genre: "offre",
      href: `/admin/offres/${o.id}`,
      titre: o.nom,
      detail: o.archiveeLe ? "Archivée" : null,
      typeLecon: null,
      brouillon: false,
      cherche: plier(o.nom),
    });
  return entrees;
}

async function chercher(requete: string) {
  const org = idOrganisme();
  let index = indexParOrganisme.get(org);
  if (!index || Date.now() - index.date > INDEX_DUREE_MS) {
    index = { date: Date.now(), entrees: await construireIndex() };
    indexParOrganisme.set(org, index);
  }
  const q = plier(requete.trim());
  const mots = q.split(" ").filter((m) => m.length > 1 || q.length === 1);
  return { q, trouves: mots.length ? index.entrees.filter((e) => mots.every((m) => e.cherche.includes(m))) : [] };
}

// Les élèves seuls (nom ou adresse), pour « Voir en tant que » (components/apercu/voir-en-tant-que.tsx) : même index,
// mêmes règles, `limite` au plus ; `total` dit combien correspondent.
export async function rechercherElevesAdmin(requete: string, limite: number) {
  const { q, trouves } = await chercher(requete);
  const eleves = trouves.filter((e) => e.genre === "eleve").sort((a, b) => Number(b.cherche.startsWith(q)) - Number(a.cherche.startsWith(q)));
  return { eleves: eleves.slice(0, limite).map((e) => ({ id: e.cle.slice("eleve:".length), nom: e.titre, email: e.detail ?? "" })), total: eleves.length };
}

// Résultats par genre (5 au plus chacun), dans l'ordre : sessions, élèves, formations, leçons, offres. Tous les mots doivent se
// trouver ; un titre qui commence par la requête passe devant.
export async function rechercherAdmin(requete: string): Promise<{ resultats: ResultatAdmin[]; total: number }> {
  const { q, trouves } = await chercher(requete);
  if (!trouves.length) return { resultats: [], total: 0 };
  const ordre: GenreAdmin[] = ["session", "eleve", "formation", "lecon", "offre"];
  const resultats = ordre.flatMap((genre) =>
    trouves
      .filter((e) => e.genre === genre)
      .sort((a, b) => Number(b.cherche.startsWith(q)) - Number(a.cherche.startsWith(q)))
      .slice(0, PAR_GENRE)
      .map((e): ResultatAdmin => ({
        cle: e.cle,
        genre: e.genre,
        href: e.href,
        titre: e.titre,
        detail: e.detail,
        typeLecon: e.typeLecon,
        brouillon: e.brouillon,
      })),
  );
  return { resultats, total: trouves.length };
}
