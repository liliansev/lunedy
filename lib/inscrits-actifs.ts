import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { dateParis, partiesParis } from "@/lib/heure-paris";
import { type EtatInscrit, type LigneInscrit, type MotifActif, MOTIFS_ACTIF, parametresDuMois, REQUETE_INSCRITS } from "@/lib/inscrits-actifs-regle";
import { idOrganisme } from "@/lib/organisme/contexte";
import { ecrireActifs } from "@/lib/organisme/registre";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Inscrits actifs de l'organisme, mois par mois (règle : lib/inscrits-actifs-regle.ts). Le mois en cours se recompte
// toutes les heures ; un mois terminé se fige le 1er suivant, à partir de 3 h : plus rien ne le change ensuite, ni un
// compte supprimé, ni une formation retirée. La base de facturation est la moyenne des trois derniers mois figés,
// arrondie à l'inférieur : elle redescend seule, et rien ne se bloque quand elle monte.

const HEURE_MS = 60 * 60_000;
const MOIS_DE_BASE = 3;
// Un serveur arrêté longtemps rattrape au plus un an
const RATTRAPAGE_MAX = 12;

const moisDe = (instant: Date) => partiesParis(instant).jour.slice(0, 7);
const jourDe = (mois: string) => new Date(`${mois}-01T00:00:00Z`);
const decaler = (mois: string, n: number) => {
  const d = jourDe(mois);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

const inscritsDuMois = (mois: string) =>
  prisma.$queryRawUnsafe<LigneInscrit[]>(REQUETE_INSCRITS, ...parametresDuMois(mois, (jour) => dateParis(jour, "00:00")));

export type Comptes = Record<EtatInscrit, number>;
const compter = (lignes: LigneInscrit[]): Comptes => {
  const comptes: Comptes = { ACTIF: 0, INACTIF: 0, JAMAIS_VENU: 0, A_VENIR: 0, ABANDON: 0, ANCIEN: 0 };
  for (const l of lignes) comptes[l.etat]++;
  return comptes;
};

const comptesFiges = (m: { actifs: number; inactifs: number; jamaisVenus: number; aVenir: number; abandons: number; anciens: number }): Comptes => ({
  ACTIF: m.actifs,
  INACTIF: m.inactifs,
  JAMAIS_VENU: m.jamaisVenus,
  A_VENIR: m.aVenir,
  ABANDON: m.abandons,
  ANCIEN: m.anciens,
});
const estMotif = (v: string): v is MotifActif => (MOTIFS_ACTIF as readonly string[]).includes(v);

// Recompte un mois : la liste des actifs suit la règle ; un compte supprimé entre-temps garde sa ligne. `figer` : le
// compte du mois s'écrit, une seule fois.
async function recompter(mois: string, figer: boolean) {
  const lignes = await inscritsDuMois(mois);
  const actifs = lignes.filter((l) => l.etat === "ACTIF");
  const jour = jourDe(mois);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('inscrits-actifs'))`;
    if (await tx.comptageMois.findUnique({ where: { mois: jour }, select: { mois: true } })) return;
    await tx.actifMois.deleteMany({ where: { mois: jour, userId: { not: null } } });
    // Un compte supprimé depuis la lecture ferait échouer l'écriture
    const presents = new Set((await tx.user.findMany({ where: { id: { in: actifs.map((l) => l.userId) } }, select: { id: true } })).map((u) => u.id));
    await tx.actifMois.createMany({
      data: actifs
        .filter((l) => presents.has(l.userId))
        .map((l) => ({ mois: jour, userId: l.userId, motifs: l.motifs, premierLe: new Date(`${l.premierLe}T00:00:00Z`) })),
    });
    if (!figer) return;
    const c = compter(lignes);
    await tx.comptageMois.create({
      data: {
        mois: jour,
        actifs: await tx.actifMois.count({ where: { mois: jour } }),
        inactifs: c.INACTIF,
        jamaisVenus: c.JAMAIS_VENU,
        aVenir: c.A_VENIR,
        abandons: c.ABANDON,
        anciens: c.ANCIEN,
      },
    });
  });
}

export async function tourInscritsActifs(maintenant = new Date()) {
  const { heure } = partiesParis(maintenant);
  const courant = moisDe(maintenant);
  const dernierFige = await prisma.comptageMois.findFirst({ orderBy: { mois: "desc" }, select: { mois: true } });
  // Premier passage : seulement les mois où une leçon a été ouverte depuis que les visites se notent par formation
  const premiereVisite = dernierFige ? null : await prisma.visiteFormation.findFirst({ orderBy: { jour: "asc" }, select: { jour: true } });
  const depuis = dernierFige ? decaler(dernierFige.mois.toISOString().slice(0, 7), 1) : (premiereVisite?.jour.toISOString().slice(0, 7) ?? courant);
  for (let i = RATTRAPAGE_MAX; i >= 1; i--) {
    const mois = decaler(courant, -i);
    // Le mois tout juste terminé attend 3 h du matin, le 1er : les dernières écritures de la veille sont passées
    if (mois < depuis || (i === 1 && partiesParis(maintenant).jour.endsWith("-01") && heure < "03:00")) continue;
    await recompter(mois, true);
  }
  await recompter(courant, false);
  const { actifs, base } = await suiviActifs(maintenant);
  await ecrireActifs(idOrganisme(), Math.max(base ?? 0, actifs));
}

// Derniers mois figés (du plus récent au plus ancien), actifs du mois en cours et base de facturation
export async function suiviActifs(maintenant = new Date()) {
  const [figes, actifs] = await Promise.all([
    prisma.comptageMois.findMany({ orderBy: { mois: "desc" }, take: RATTRAPAGE_MAX }),
    prisma.actifMois.count({ where: { mois: jourDe(moisDe(maintenant)) } }),
  ]);
  const base = figes.slice(0, MOIS_DE_BASE);
  return {
    actifs,
    base: base.length ? Math.floor(base.reduce((t, m) => t + m.actifs, 0) / base.length) : null,
    moisDeBase: base.length,
    figes: figes.map((m) => ({
      mois: m.mois.toISOString().slice(0, 7),
      actifs: m.actifs,
    })),
  };
}

export const moisCourant = () => moisDe(new Date());

export type InscritDuMois = { id: string; nom: string; email: string; motifs: MotifActif[]; premierLe: string | null };
export type DetailMois = {
  mois: string;
  fige: boolean;
  comptes: Comptes;
  etat: EtatInscrit;
  inscrits: InscritDuMois[];
  // Inscrits de cet état qui répondent à la recherche, comptes supprimés à part
  total: number;
  supprimes: number;
  page: number;
  pages: number;
};

// Un mois : les six états et une page des inscrits de l'un d'eux, avec ce qui rend actifs les actifs. Le mois en cours se
// recompte à la demande ; un mois figé se lit tel quel, et ne garde que la liste de ses actifs. null : mois inconnu.
export async function detailMois(
  mois: string,
  { etat, q, page: pageDemandee, parPage }: { etat: EtatInscrit; q: string; page: number; parPage: number },
): Promise<DetailMois | null> {
  const jour = jourDe(mois);
  const supprimes = await prisma.actifMois.count({ where: { mois: jour, userId: null } });
  const cherche: Prisma.UserWhereInput = q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {};
  const paginer = (total: number) => {
    const pages = Math.max(1, Math.ceil(total / parPage));
    const page = Math.min(pageDemandee, pages);
    return { total, pages, page, skip: (page - 1) * parPage, take: parPage };
  };
  if (mois === moisDe(new Date())) {
    const lignes = await inscritsDuMois(mois);
    const comptes = compter(lignes);
    const parId = new Map(lignes.filter((l) => l.etat === etat).map((l) => [l.userId, l]));
    const where: Prisma.UserWhereInput = { id: { in: [...parId.keys()] }, ...cherche };
    const { skip, take, ...pagination } = paginer(q ? await prisma.user.count({ where }) : parId.size);
    const eleves = await prisma.user.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take,
      select: { id: true, name: true, email: true },
    });
    const inscrits = eleves.map((e) => {
      const l = parId.get(e.id);
      return { id: e.id, nom: e.name, email: e.email, motifs: l?.motifs ?? [], premierLe: l?.premierLe ?? null };
    });
    return { mois, fige: false, comptes: { ...comptes, ACTIF: comptes.ACTIF + supprimes }, etat, inscrits, supprimes, ...pagination };
  }
  const fige = await prisma.comptageMois.findUnique({ where: { mois: jour } });
  if (!fige) return null;
  const where: Prisma.ActifMoisWhereInput = { mois: jour, userId: { not: null }, ...(q ? { user: cherche } : {}) };
  const { skip, take, ...pagination } = paginer(q ? await prisma.actifMois.count({ where }) : fige.actifs - supprimes);
  const lignes = await prisma.actifMois.findMany({
    where,
    orderBy: [{ user: { name: "asc" } }, { id: "asc" }],
    skip,
    take,
    select: { motifs: true, premierLe: true, user: { select: { id: true, name: true, email: true } } },
  });
  const inscrits = lignes.flatMap(({ user, motifs, premierLe }) =>
    user ? [{ id: user.id, nom: user.name, email: user.email, motifs: motifs.filter(estMotif), premierLe: premierLe.toISOString().slice(0, 10) }] : [],
  );
  return { mois, fige: true, comptes: comptesFiges(fige), etat: "ACTIF", inscrits, supprimes, ...pagination };
}

const globale = globalThis as unknown as { tourInscritsActifs?: ReturnType<typeof setInterval> };

export function demarrerInscritsActifs() {
  if (globale.tourInscritsActifs) return;
  let enCours = false;
  const lancer = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("inscrits-actifs", () => tourInscritsActifs(), { parallele: 1 });
    } catch (erreur) {
      console.error("[inscrits-actifs] tour en échec", erreur);
    } finally {
      enCours = false;
    }
  };
  globale.tourInscritsActifs = setInterval(lancer, HEURE_MS);
  globale.tourInscritsActifs.unref();
  // Deux minutes après le démarrage : la mise en ligne passe d'abord
  setTimeout(lancer, 2 * 60_000).unref();
}
