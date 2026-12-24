import "server-only";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { typographie } from "@/lib/typographie";

// « Depuis votre dernière visite » (accueil, revue de design du 2026-12-04, B4) : ce qui est arrivé pour l'élève depuis
// son dernier jour de visite, et qu'aucun autre endroit de l'accueil ne lui dit : une réponse à l'une de ses questions,
// un livrable corrigé. Le prochain live a déjà sa bande, la formation finie sa ligne.
//
// Dernière visite : le dernier jour noté dans `VisiteJour` (une ligne par jour de Paris où l'élève a ouvert une leçon)
// avant aujourd'hui ; tout ce qui est arrivé depuis le début de ce jour-là compte, pour ne rien perdre de ce qui est
// arrivé après son passage. Sans visite passée, ou si elle est ancienne : 14 jours au plus. Rien n'est noté « lu » :
// la rangée s'efface d'elle-même au jour de visite suivant.

const JOURS_MAX = 14;
const LIGNES_MAX = 4;
const JOUR = 86_400_000;

export type Nouveaute = {
  cle: string;
  genre: "reponse" | "correction";
  // Réponse marquée « équipe »
  equipe: boolean;
  lecon: string;
  href: string;
  date: Date;
};

// `formationIds` : formations que l'élève peut ouvrir aujourd'hui (accès en cours) ; une réponse sous une leçon qu'il ne
// peut plus lire n'est pas annoncée.
export async function nouveautesDeLEleve(userId: string, formationIds: string[], maintenant = new Date()): Promise<Nouveaute[]> {
  if (!formationIds.length) return [];
  const aujourdhui = new Date(`${partiesParis(maintenant).jour}T00:00:00Z`);
  const visite = await prisma.visiteJour.findFirst({ where: { userId, jour: { lt: aujourdhui } }, orderBy: { jour: "desc" }, select: { jour: true } });
  const plancher = new Date(maintenant.getTime() - JOURS_MAX * JOUR);
  // `jour` est le jour de Paris écrit à minuit UTC : une ou deux heures plus large que le jour de Paris, sans gravité.
  const depuis = visite && visite.jour > plancher ? visite.jour : plancher;
  const lecon = { statut: "PUBLIEE" as const, module: { formationId: { in: formationIds } } };
  const choisie = { slug: true, titre: true, module: { select: { formation: { select: { slug: true } } } } } as const;

  const [reponses, corrections] = await Promise.all([
    prisma.commentaire.findMany({
      where: { createdAt: { gte: depuis }, supprimeLe: null, userId: { not: userId }, parent: { userId, supprimeLe: null }, lecon },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, parentId: true, equipe: true, createdAt: true, lecon: { select: choisie } },
    }),
    prisma.depotAtelier.findMany({
      where: { userId, statut: "CORRIGE", corrigeLe: { gte: depuis }, lecon },
      orderBy: { corrigeLe: "desc" },
      take: LIGNES_MAX,
      select: { id: true, corrigeLe: true, lecon: { select: choisie } },
    }),
  ]);

  const adresse = (l: (typeof reponses)[number]["lecon"]) => `/formations/${l.module.formation.slug}/${l.slug}`;
  const nouveautes: Nouveaute[] = [];
  // Une ligne par question : sa réponse la plus récente, celle de l'équipe d'abord.
  const vues = new Set<string>();
  for (const r of [...reponses].sort((a, b) => Number(b.equipe) - Number(a.equipe) || b.createdAt.getTime() - a.createdAt.getTime())) {
    if (!r.parentId || vues.has(r.parentId)) continue;
    vues.add(r.parentId);
    nouveautes.push({
      cle: `reponse:${r.id}`,
      genre: "reponse",
      equipe: r.equipe,
      lecon: typographie(r.lecon.titre),
      href: `${adresse(r.lecon)}#commentaire-${r.id}`,
      date: r.createdAt,
    });
  }
  for (const d of corrections) {
    if (!d.corrigeLe) continue;
    nouveautes.push({
      cle: `correction:${d.id}`,
      genre: "correction",
      equipe: true,
      lecon: typographie(d.lecon.titre),
      href: adresse(d.lecon),
      date: d.corrigeLe,
    });
  }
  return nouveautes.sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, LIGNES_MAX);
}
