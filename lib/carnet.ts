import "server-only";
import { prisma } from "@/lib/db";
import { PARAMETRE_TEMPS } from "@/lib/lecon-suite";
import { typographie } from "@/lib/typographie";

// « Mon carnet » de l'élève : ce qu'il a laissé dans les leçons, réuni en une page. Trois onglets : - Notes : ses notes
// privées écrites (texte), avec le moment de la vidéo ; - Marque-pages : les repères posés depuis le lecteur sans texte
// ; - Questions : les questions qu'il a posées sous les leçons, et si l'équipe y a répondu. Seulement les leçons
// publiées de formations publiées (une leçon repassée en brouillon ne se montre pas). Une leçon dont l'accès est
// terminé reste listée : ce sont ses notes, la page de la formation dit l'accès terminé.

const MAX = 500;

export type LeconCarnet = { id: string; titre: string; href: string; formation: string; formationSlug: string };
export type NoteCarnet = { id: string; texte: string | null; secondes: number | null; le: Date; href: string };
export type GroupeNotes = { lecon: LeconCarnet; notes: NoteCarnet[] };
export type QuestionCarnet = {
  id: string;
  texte: string;
  le: Date;
  href: string;
  lecon: LeconCarnet;
  reponses: number;
  // Une réponse de l'équipe (equipe vrai) : la question est traitée
  repondue: boolean;
  derniereReponse: Date | null;
};

const LECON_VISIBLE = { statut: "PUBLIEE" as const, module: { formation: { statut: "PUBLIEE" as const } } };
const SELECT_LECON = { id: true, slug: true, titre: true, module: { select: { formation: { select: { slug: true, titre: true } } } } } as const;

type LeconLue = { id: string; slug: string; titre: string; module: { formation: { slug: string; titre: string } } };
const leconCarnet = (l: LeconLue): LeconCarnet => ({
  id: l.id,
  titre: typographie(l.titre),
  href: `/formations/${l.module.formation.slug}/${l.slug}`,
  formation: typographie(l.module.formation.titre),
  formationSlug: l.module.formation.slug,
});

// Notes et marque-pages, groupés par leçon : la leçon de la note la plus récente d'abord, et dans une leçon l'ordre de
// la vidéo (comme l'onglet Notes de la leçon).
export async function notesDuCarnet(userId: string): Promise<{ notes: GroupeNotes[]; reperes: GroupeNotes[] }> {
  const lues = await prisma.note.findMany({
    where: { userId, lecon: LECON_VISIBLE },
    orderBy: { createdAt: "desc" },
    take: MAX,
    select: { id: true, texte: true, secondes: true, createdAt: true, lecon: { select: SELECT_LECON } },
  });
  const grouper = (liste: typeof lues): GroupeNotes[] => {
    const groupes = new Map<string, GroupeNotes>();
    for (const n of liste) {
      const lecon = leconCarnet(n.lecon);
      const groupe = groupes.get(lecon.id) ?? { lecon, notes: [] };
      groupe.notes.push({
        id: n.id,
        texte: n.texte?.trim() ? n.texte.trim() : null,
        secondes: n.secondes,
        le: n.createdAt,
        href: n.secondes !== null ? `${lecon.href}?${PARAMETRE_TEMPS}=${n.secondes}` : lecon.href,
      });
      groupes.set(lecon.id, groupe);
    }
    for (const g of groupes.values()) g.notes.sort((a, b) => (a.secondes ?? Infinity) - (b.secondes ?? Infinity) || +a.le - +b.le);
    return [...groupes.values()];
  };
  return { notes: grouper(lues.filter((n) => n.texte?.trim())), reperes: grouper(lues.filter((n) => !n.texte?.trim())) };
}

// Questions posées par l'élève (premier message d'un fil, pas supprimé), la plus récente d'abord
export async function questionsDuCarnet(userId: string): Promise<QuestionCarnet[]> {
  const lues = await prisma.commentaire.findMany({
    where: { userId, parentId: null, supprimeLe: null, lecon: LECON_VISIBLE },
    orderBy: { createdAt: "desc" },
    take: MAX,
    select: {
      id: true,
      texte: true,
      createdAt: true,
      lecon: { select: SELECT_LECON },
      reponses: { where: { supprimeLe: null }, orderBy: { createdAt: "desc" }, select: { equipe: true, createdAt: true } },
    },
  });
  return lues.map((q) => {
    const lecon = leconCarnet(q.lecon);
    return {
      id: q.id,
      texte: q.texte,
      le: q.createdAt,
      href: `${lecon.href}#commentaire-${q.id}`,
      lecon,
      reponses: q.reponses.length,
      repondue: q.reponses.some((r) => r.equipe),
      derniereReponse: q.reponses[0]?.createdAt ?? null,
    };
  });
}
