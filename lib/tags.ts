import "server-only";
import { SANS_APERCU, sqlSansApercu } from "@/lib/apercu";
import { prisma } from "@/lib/db";

// Groupes d'accès (modèle `Tag`, nom historique ; « groupe d'accès » dans l'interface, le mot « tag » y est réservé aux
// étiquettes) de la page « Groupes d'accès » (/admin/groupes), dans l'ordre d'attribution des couleurs, avec ce qu'ils
// ouvrent et qui les a. Les comptes d'aperçu des admins (lib/apercu.ts) ne comptent ni comme élèves actifs ni comme
// accès donnés : afficher un groupe en tant que membre ne l'empêche pas d'être supprimé.
export async function listeTagsAdmin() {
  const [tags, actifs] = await Promise.all([
    prisma.tag.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        cle: true,
        nom: true,
        couleur: true,
        archiveLe: true,
        // « Accès aux lives » (lib/public-lives.ts) : le groupe ouvre les lives sans groupe précis
        lives: true,
        // Offres qui donnent ce tag (lib/offres.ts) : la vente vit sur elles, dans l'ordre de leur création.
        offres: { orderBy: { createdAt: "asc" }, select: { id: true, nom: true, archiveeLe: true } },
        formations: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true, statut: true } },
        _count: { select: { acces: { where: { user: SANS_APERCU } }, evenements: true, liens: true } },
      },
    }),
    // Élèves distincts (un élève peut avoir le même tag deux fois : acheté puis offert). L'heure vient de Node, comme
    // pour les requêtes Prisma : les dates sont stockées en UTC sans fuseau, quel que soit celui du serveur Postgres.
    prisma.$queryRaw<{ tagId: string; eleves: number }[]>`
      SELECT a."tagId", COUNT(DISTINCT a."userId")::int AS eleves
      FROM "Acces" a JOIN "user" u ON u.id = a."userId"
      WHERE u.role = 'ELEVE' AND ${sqlSansApercu(`u."email"`)} AND a."retireLe" IS NULL AND (a.fin IS NULL OR a.fin > ${new Date()})
      GROUP BY a."tagId"`,
  ]);
  const parTag = new Map(actifs.map((l) => [l.tagId, l.eleves]));
  return tags.map(({ _count, ...t }) => ({
    ...t,
    elevesActifs: parTag.get(t.id) ?? 0,
    accesDonnes: _count.acces,
    evenements: _count.evenements,
    liens: _count.liens,
  }));
}

export type TagAdmin = Awaited<ReturnType<typeof listeTagsAdmin>>[number];

// Tags archivés (Tag.archiveLe), par clé : retirés des sélecteurs de l'admin, sauf là où ils sont déjà choisis.
export async function clesArchivees() {
  return new Set((await prisma.tag.findMany({ where: { archiveLe: { not: null } }, select: { cle: true } })).map((t) => t.cle));
}

// Marque les tags archivés d'une liste lue ailleurs (tagsAcces de lib/eleves.ts) : le sélecteur de tags et le filtre de
// la liste des élèves les cachent, sauf ceux déjà choisis.
export async function marquerArchives<T extends { cle: string }>(tags: T[]): Promise<(T & { archive: boolean })[]> {
  const archivees = await clesArchivees();
  return tags.map((t) => ({ ...t, archive: archivees.has(t.cle) }));
}

// Formations qu'un tag peut ouvrir, dans l'ordre du catalogue
export function formationsRattachables() {
  return prisma.formation.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true, statut: true } });
}

// Ce qu'un tag ouvre, dit à l'élève (e-mail de bienvenue) : les titres des formations publiées qu'il ouvre
// (« Gestion de projet », « Gestion de projet et Bureautique »), sinon son nom (Les lives, qui n'ouvre que des lives).
// Le nom d'un tag peut être interne (« CPF - Make », « Bundle complet ») : l'élève lit le titre de ce qu'il a acheté.
// Le libellé est un nom propre : le gabarit le pose sans préposition (« Votre accès est ouvert : Gestion de projet. »).
export async function offreDuTag(tagId: string) {
  const tag = await prisma.tag.findUnique({
    where: { id: tagId },
    select: { nom: true, formations: { where: { statut: "PUBLIEE" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { titre: true } } },
  });
  if (!tag) return null;
  const titres = tag.formations.map((f) => f.titre);
  if (!titres.length) return tag.nom;
  return titres.length > 1 ? `${titres.slice(0, -1).join(", ")} et ${titres.at(-1)}` : titres[0];
}
