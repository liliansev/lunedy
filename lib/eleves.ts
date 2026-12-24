import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { CouleurTag, OrigineAcces } from "@/generated/prisma/enums";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { ilYa as ilYaRelatif } from "@/lib/date-relative";
import { partiesParis } from "@/lib/heure-paris";
import { facultatifsParJour, facultatifsDuJour, relancesParJour } from "@/lib/quota-email";
import type { FiltreEleves, ParametresEleves } from "@/lib/validations/eleves";
import { TRI_PAR_DEFAUT, type TriEleves } from "@/components/admin/eleves/tri";

export type StatutAcces = "actif" | "fin_programmee" | "termine" | "retire";

export function statutAcces(acces: { fin: Date | null; retireLe: Date | null }, maintenant = new Date()): StatutAcces {
  if (acces.retireLe) return "retire";
  if (!acces.fin) return "actif";
  return acces.fin > maintenant ? "fin_programmee" : "termine";
}

// Origine d'un accès, au fil d'une phrase (« À vie · donné à la main ») : la même formule partout dans l'admin
// (2026-11-13 : « donné à la main », à la place de « manuel » et « Donné »).
export const LIBELLE_ORIGINE = { ACHAT: "achat", IMPORT_CIRCLE: "import Circle", MANUEL: "donné à la main", AUTOMATISATION: "automatisation" } as const;

export const ELEVES_PAR_PAGE = 50;
// Au téléphone, une page plus courte : la liste sert aux gestes rapides (retrouver un élève, donner un accès).
export const ELEVES_PAR_PAGE_TELEPHONE = 20;
// « Expirent bientôt » : un accès encore ouvert dont la fin tombe dans ce délai.
export const JOURS_BIENTOT = 30;
const JOUR = 86_400_000;

// État d'ensemble des accès d'un élève (colonne « Accès » de la liste, ligne d'accès de la fiche) :
// actif ; expire (un tag encore ouvert se ferme dans les 30 jours, même si un autre tag dure : c'est ce que montre le
// filtre « Expirent bientôt », R-ADM-5) ; retire ou termine (plus aucun accès ouvert : le dernier fermé dit lequel) ;
// aucun. `acces` : l'accès qui porte l'état (celui qui se ferme le plus tôt parmi les tags qui expirent, sinon le plus
// durable des ouverts, sinon le dernier fermé), pour en dire la date, le tag et l'origine.
export type EtatAcces = "actif" | "expire" | "retire" | "termine" | "aucun";

type AccesDate = { fin: Date | null; retireLe: Date | null; tag?: { cle: string } };

// À vie l'emporte, sinon la fin la plus lointaine.
const plusDurable = <A extends AccesDate>(acces: A[]) => acces.reduce((m, a) => (!m.fin ? m : !a.fin || a.fin > m.fin ? a : m));

// Accès qui porte chaque tag ouvert : le plus durable des accès ouverts à ce tag (un tag acheté deux fois ne se ferme
// qu'avec le dernier).
function parTagOuvert<A extends AccesDate>(ouverts: A[]) {
  const groupes = new Map<string, A[]>();
  for (const a of ouverts) groupes.set(a.tag?.cle ?? "", [...(groupes.get(a.tag?.cle ?? "") ?? []), a]);
  return [...groupes.values()].map(plusDurable);
}

const finitBientot = (a: AccesDate, maintenant: Date) => a.fin !== null && a.fin.getTime() <= maintenant.getTime() + JOURS_BIENTOT * JOUR;

export function etatAcces<A extends AccesDate>(acces: A[], maintenant: Date): { etat: EtatAcces; acces: A | null } {
  const ouverts = acces.filter((a) => !a.retireLe && (!a.fin || a.fin > maintenant));
  if (ouverts.length) {
    const expirent = parTagOuvert(ouverts).filter((a) => finitBientot(a, maintenant));
    if (expirent.length) return { etat: "expire", acces: expirent.reduce((m, a) => (a.fin! < m.fin! ? a : m)) };
    return { etat: "actif", acces: plusDurable(ouverts) };
  }
  if (!acces.length) return { etat: "aucun", acces: null };
  const fermeture = (a: A) => (a.retireLe ?? a.fin ?? new Date(0)).getTime();
  const dernier = acces.reduce((m, a) => (fermeture(a) > fermeture(m) ? a : m));
  return { etat: dernier.retireLe ? "retire" : "termine", acces: dernier };
}

// Élèves dont un tag ouvert se ferme dans les 30 jours : même règle que la colonne « Accès » (etatAcces). Lu en une
// requête sur les accès ouverts, puis regroupé par élève et par tag (un autre accès au même tag qui dure le garde ouvert).
async function idsExpirentBientot(maintenant: Date, tag: string) {
  const ouverts = await prisma.acces.findMany({
    where: { retireLe: null, OR: [{ fin: null }, { fin: { gt: maintenant } }], user: ELEVE, ...(tag ? { tag: { cle: tag } } : {}) },
    select: { userId: true, fin: true, retireLe: true, tag: { select: { cle: true } } },
  });
  const parEleve = new Map<string, typeof ouverts>();
  for (const a of ouverts) parEleve.set(a.userId, [...(parEleve.get(a.userId) ?? []), a]);
  return [...parEleve].filter(([, acces]) => parTagOuvert(acces).some((a) => finitBientot(a, maintenant))).map(([id]) => id);
}

// Avec un tag choisi, chaque filtre porte sur les accès à ce tag : « Actifs » = l'ont encore,
// « Sans accès » = l'ont eu mais ne l'ont plus, « Tous » = l'ont reçu un jour.
async function conditionFiltre(filtre: FiltreEleves, maintenant: Date, tag = ""): Promise<Prisma.UserWhereInput> {
  const duTag: Prisma.AccesWhereInput = tag ? { tag: { cle: tag } } : {};
  const actif: Prisma.AccesWhereInput = { retireLe: null, OR: [{ fin: null }, { fin: { gt: maintenant } }], ...duTag };
  switch (filtre) {
    case "actifs":
      return { acces: { some: actif } };
    case "bientot":
      return { id: { in: await idsExpirentBientot(maintenant, tag) } };
    case "invitations":
      // Le lien magique passe emailVerified à vrai à la première connexion.
      return { emailVerified: false, acces: { some: actif } };
    case "sans-acces":
      return tag ? { acces: { some: duTag, none: actif } } : { acces: { none: actif } };
    case "tous":
      return tag ? { acces: { some: duTag } } : {};
  }
}

// Recherche sans accents ni casse, mot par mot (R-ADM-6) : « elodie dupont » trouve « Élodie Dupont » comme
// « dupont élodie », chaque mot dans le nom ou l'adresse. Normalisation faite en SQL (translate, sans extension
// Postgres à installer) et, côté requête, en JavaScript avec la même table.
const ACCENTUES = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝŸ’";
const SANS_ACCENT = [...ACCENTUES].map((c) => (c === "’" ? "'" : c.normalize("NFD")[0])).join("");
const LIGATURES: [RegExp, string][] = [
  [/[œŒ]/g, "oe"],
  [/[æÆ]/g, "ae"],
];

function normaliser(texte: string) {
  const sans = [...texte].map((c) => SANS_ACCENT[ACCENTUES.indexOf(c)] ?? c).join("");
  return LIGATURES.reduce((t, [motif, remplacement]) => t.replace(motif, remplacement), sans).toLowerCase();
}

// Colonne normalisée côté base : mêmes remplacements que normaliser(), puis lower() (sûr en ASCII quelle que soit la
// collation de la base).
const colonneNormalisee = (colonne: "name" | "email") =>
  Prisma.sql`lower(replace(replace(replace(replace(translate(u.${Prisma.raw(`"${colonne}"`)}, ${ACCENTUES}, ${SANS_ACCENT}), 'œ', 'oe'), 'Œ', 'oe'), 'æ', 'ae'), 'Æ', 'ae'))`;

async function conditionRecherche(q: string): Promise<Prisma.UserWhereInput> {
  // Six mots au plus : au-delà, la recherche ne gagne rien et la requête s'allonge.
  const mots = normaliser(q).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!mots.length) return {};
  // Les jokers de LIKE (%, _) et l'échappement (\) tapés par l'admin se cherchent tels quels.
  const motifs = mots.map((m) => `%${m.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  const conditions = motifs.map((motif) => Prisma.sql`(${colonneNormalisee("name")} LIKE ${motif} OR ${colonneNormalisee("email")} LIKE ${motif})`);
  const lignes = await prisma.$queryRaw<{ id: string }[]>`SELECT u."id" FROM "user" u WHERE ${Prisma.join(conditions, " AND ")}`;
  return { id: { in: lignes.map((l) => l.id) } };
}

// Les élèves de l'administration : rôle ELEVE, hors comptes d'aperçu des admins (lib/apercu.ts), qui ne comptent nulle part.
const ELEVE: Prisma.UserWhereInput = { role: "ELEVE", ...SANS_APERCU };

// Élèves qui portent un tag (étiquette, lib/etiquettes.ts) ; sans tag choisi, aucune condition.
const conditionEtiquette = (etiquette = ""): Prisma.UserWhereInput => (etiquette ? { etiquettes: { some: { etiquetteId: etiquette } } } : {});

// Élèves concernés par une automatisation (lib/automatisations.ts) : ceux dont elle a abandonné les 30 derniers jours, ou
// ceux d'un e-mail d'alerte (son lot) ; sans valeur, aucune condition.
function conditionConcerne(concerne = ""): Prisma.UserWhereInput {
  const [genre, id] = concerne.split(":");
  if (!id) return {};
  if (genre === "alerte") return { alertesAuto: { some: { lot: id } } };
  return {
    activites: {
      some: {
        type: "automatisation.echec",
        createdAt: { gt: new Date(Date.now() - 30 * 86_400_000) },
        AND: [{ details: { path: ["automatisationId"], equals: id } }, { details: { path: ["dernier"], equals: true } }],
      },
    },
  };
}

// Nombre d'élèves par filtre, pour le groupe d'accès, le tag et la recherche en cours (contrôle segmenté, « Tags de ces
// élèves ») : « zzzz » sans résultat dit « Tous 0 », pas le total de l'école.
export async function compteursEleves(tag = "", etiquette = "", concerne = "", q = "") {
  const maintenant = new Date();
  const recherche = await conditionRecherche(q);
  const compter = async (f: FiltreEleves) =>
    prisma.user.count({
      where: { AND: [ELEVE, recherche, conditionEtiquette(etiquette), conditionConcerne(concerne), await conditionFiltre(f, maintenant, tag)] },
    });
  const [tous, actifs, bientot, invitations, sansAcces] = await Promise.all([
    compter("tous"),
    compter("actifs"),
    compter("bientot"),
    compter("invitations"),
    compter("sans-acces"),
  ]);
  return { tous, actifs, bientot, invitations, "sans-acces": sansAcces } satisfies Record<FiltreEleves, number>;
}

// Progression d'un élève dans une formation : leçons publiées hors jalon (comme la fiche élève), terminées,
// et dernier passage sur l'une d'elles.
export type ProgressionFormation = { formationId: string; titre: string; publiee: boolean; total: number; terminees: number; derniere: Date | null };

// Formations qu'un élève a ouvertes un jour (accès retiré compris : sa progression reste) ou commencées, en une requête.
async function progressionsParEleve(ids: string[]) {
  const parEleve = new Map<string, ProgressionFormation[]>();
  if (!ids.length) return parEleve;
  const lignes = await prisma.$queryRaw<(ProgressionFormation & { userId: string })[]>`
    WITH suivies AS (
      SELECT a."userId", ft."A" AS "formationId"
      FROM "Acces" a JOIN "_FormationToTag" ft ON ft."B" = a."tagId"
      WHERE a."userId" = ANY(${ids})
      UNION
      SELECT p."userId", m."formationId"
      FROM "Progression" p JOIN "Lecon" l ON l.id = p."leconId" JOIN "Module" m ON m.id = l."moduleId"
      WHERE p."userId" = ANY(${ids})
    )
    SELECT s."userId", f.id AS "formationId", f.titre, f.statut = 'PUBLIEE' AS publiee,
      COUNT(l.id)::int AS total,
      (COUNT(p."leconId") FILTER (WHERE p.statut = 'TERMINEE'))::int AS terminees,
      MAX(p."updatedAt") AS derniere
    FROM suivies s
    JOIN "Formation" f ON f.id = s."formationId"
    LEFT JOIN "Module" m ON m."formationId" = f.id
    LEFT JOIN "Lecon" l ON l."moduleId" = m.id AND l.statut = 'PUBLIEE' AND l.type <> 'JALON' AND NOT m.optionnel
    LEFT JOIN "Progression" p ON p."leconId" = l.id AND p."userId" = s."userId"
    GROUP BY s."userId", f.id
    ORDER BY f.position, f."createdAt"`;
  for (const { userId, ...ligne } of lignes) parEleve.set(userId, [...(parEleve.get(userId) ?? []), ligne]);
  return parEleve;
}

// La formation que l'élève suit : la dernière où il est passé, sinon la première publiée du catalogue (une formation
// sans leçon publiée ne se suit pas). Même choix sur la liste et sur la fiche.
export function formationSuivie<F extends { total: number; publiee: boolean; derniere: Date | null }>(formations: F[]): F | null {
  const suivables = formations.filter((f) => f.total > 0);
  const instant = (f: F) => f.derniere?.getTime() ?? -1;
  return suivables.toSorted((a, b) => instant(b) - instant(a) || Number(b.publiee) - Number(a.publiee))[0] ?? null;
}

// Dernière activité notée : précise pour une session ou une leçon, au jour près pour une visite (VisiteJour).
export type DerniereActivite = { date: Date; precise: boolean };

async function dernieresActivites(ids: string[]) {
  const parEleve = new Map<string, DerniereActivite>();
  if (!ids.length) return parEleve;
  const [sessions, progressions, visites] = await Promise.all([
    prisma.session.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { updatedAt: true } }),
    prisma.progression.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { updatedAt: true } }),
    prisma.visiteJour.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { jour: true } }),
  ]);
  for (const ligne of [...sessions, ...progressions]) {
    const date = ligne._max.updatedAt;
    const actuelle = parEleve.get(ligne.userId);
    if (date && (!actuelle || date > actuelle.date)) parEleve.set(ligne.userId, { date, precise: true });
  }
  // Une visite plus récente que tout le reste : on ne connaît que son jour.
  for (const ligne of visites) {
    const jour = ligne._max.jour;
    if (!jour) continue;
    const actuelle = parEleve.get(ligne.userId);
    if (!actuelle || jour.toISOString().slice(0, 10) > partiesParis(actuelle.date).jour) parEleve.set(ligne.userId, { date: jour, precise: false });
  }
  return parEleve;
}

// Jour de Paris d'une activité : une visite (VisiteJour) est stockée à minuit UTC du jour de Paris qu'elle désigne.
const jourDe = ({ date, precise }: DerniereActivite) => (precise ? partiesParis(date).jour : date.toISOString().slice(0, 10));

// Écart en jours de calendrier (heure de Paris) entre une activité et maintenant : 0 aujourd'hui, 1 hier.
export function joursDepuis(activite: DerniereActivite, maintenant: Date) {
  return Math.round((Date.parse(`${partiesParis(maintenant).jour}T00:00:00Z`) - Date.parse(`${jourDe(activite)}T00:00:00Z`)) / JOUR);
}

// « Il y a 35 min », « Il y a 2 h », « Hier », « Il y a 9 jours », « Il y a 3 sem. », « Il y a 2 mois » (maquette v5),
// écriture commune à tout le produit (lib/date-relative.ts). Au jour près, une activité du jour se dit « Aujourd’hui ».
export function ilYa(activite: DerniereActivite, maintenant: Date) {
  return ilYaRelatif(activite.date, maintenant, { precise: activite.precise, majuscule: true });
}

// Même chose en minuscules, pour la colonne « Dernière activité » et les cartes du téléphone : « il y a 5 jours »,
// comme sous les commentaires (une seule forme relative dans l'admin).
export function ilYaCourt(activite: DerniereActivite, maintenant: Date) {
  return ilYaRelatif(activite.date, maintenant, { precise: activite.precise });
}

export type AccesListe = {
  id: string;
  origine: OrigineAcces;
  debut: Date;
  fin: Date | null;
  retireLe: Date | null;
  abonnementStripeId: string | null;
  // Paiement en plusieurs fois en cours (lib/offres.ts)
  echeancesFinPrevue: Date | null;
  tag: { cle: string; nom: string; couleur: CouleurTag };
  statut: StatutAcces;
};

// Ordre de la base pour les tris qu'elle sait faire seule (inscription, nom) ; l'activité et la progression se
// calculent (clesDeTri).
function ordreBase(tri: TriEleves): Prisma.UserOrderByWithRelationInput[] {
  switch (tri) {
    case "inscrit-asc":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "nom":
      return [{ name: "asc" }, { id: "asc" }];
    case "nom-desc":
      return [{ name: "desc" }, { id: "asc" }];
    default:
      return [{ createdAt: "desc" }, { id: "asc" }];
  }
}

// Tri par dernière activité ou par progression : la clé de chaque élève de la recherche (toutes les pages), puis la page
// découpée dans cet ordre. Un élève jamais connecté a la plus petite activité, un élève sans formation suivie la plus
// petite progression : ils finissent la liste dans le sens par défaut. À égalité, le plus récent inscrit d'abord.
async function idsTries(where: Prisma.UserWhereInput, tri: TriEleves, debut: number, nombre: number) {
  const tous = await prisma.user.findMany({ where, select: { id: true, createdAt: true, emailVerified: true } });
  const ids = tous.map((u) => u.id);
  const cle = new Map<string, number>();
  if (tri.startsWith("activite")) {
    const activites = await dernieresActivites(ids);
    for (const u of tous) cle.set(u.id, !u.emailVerified ? -2 : (activites.get(u.id)?.date.getTime() ?? -1));
  } else {
    const progressions = await progressionsParEleve(ids);
    for (const u of tous) {
      const suivie = formationSuivie(progressions.get(u.id) ?? []);
      cle.set(u.id, suivie ? suivie.terminees / suivie.total : -1);
    }
  }
  const sens = tri.endsWith("-asc") ? 1 : -1;
  return tous
    .toSorted((a, b) => sens * (cle.get(a.id)! - cle.get(b.id)!) || b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id))
    .slice(debut, debut + nombre)
    .map((u) => u.id);
}

const SELECTION_LISTE = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  emailVerified: true,
  acces: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      origine: true,
      debut: true,
      fin: true,
      retireLe: true,
      abonnementStripeId: true,
      echeancesFinPrevue: true,
      tag: { select: { cle: true, nom: true, couleur: true } },
    },
  },
} satisfies Prisma.UserSelect;

export async function listeEleves(
  { q, filtre, tag, etiquette, concerne, page }: ParametresEleves,
  { tri = TRI_PAR_DEFAUT, parPage = ELEVES_PAR_PAGE }: { tri?: TriEleves; parPage?: number } = {},
) {
  const maintenant = new Date();
  const [recherche, condition] = await Promise.all([conditionRecherche(q), conditionFiltre(filtre, maintenant, tag)]);
  const where: Prisma.UserWhereInput = { AND: [ELEVE, recherche, condition, conditionEtiquette(etiquette), conditionConcerne(concerne)] };
  const total = await prisma.user.count({ where });
  const pages = Math.max(1, Math.ceil(total / parPage));
  const pageCourante = Math.min(page, pages);
  const debut = (pageCourante - 1) * parPage;
  const calcule = tri.startsWith("activite") || tri.startsWith("progression");
  const ordre = calcule ? await idsTries(where, tri, debut, parPage) : null;
  const lus = ordre
    ? await prisma.user.findMany({ where: { id: { in: ordre } }, select: SELECTION_LISTE })
    : await prisma.user.findMany({ where, orderBy: ordreBase(tri), skip: debut, take: parPage, select: SELECTION_LISTE });
  const rang = new Map(ordre?.map((id, i) => [id, i]));
  const eleves = ordre ? lus.toSorted((a, b) => rang.get(a.id)! - rang.get(b.id)!) : lus;

  const ids = eleves.map((e) => e.id);
  const [progressions, activites] = await Promise.all([progressionsParEleve(ids), dernieresActivites(ids)]);

  return {
    total,
    page: pageCourante,
    pages,
    debut: total ? debut + 1 : 0,
    maintenant,
    eleves: eleves.map((e) => ({
      ...e,
      acces: e.acces.map((a): AccesListe => ({ ...a, statut: statutAcces(a, maintenant) })),
      progression: formationSuivie(progressions.get(e.id) ?? []),
      activite: activites.get(e.id) ?? null,
    })),
  };
}

// Nombre d'élèves d'une recherche de la liste (toutes les pages), pour l'action groupée sur les tags.
export async function compterEleves({ q, filtre, tag, etiquette, concerne }: Omit<ParametresEleves, "page">) {
  const [recherche, condition] = await Promise.all([conditionRecherche(q), conditionFiltre(filtre, new Date(), tag)]);
  return prisma.user.count({ where: { AND: [ELEVE, recherche, condition, conditionEtiquette(etiquette), conditionConcerne(concerne)] } });
}

// Tous les élèves d'une recherche de la liste (toutes les pages), pour poser ou retirer un tag sur eux d'un coup
// (app/(admin)/admin/tags/actions.ts). `plafond` : au-delà, rien n'est rendu (la page demande de filtrer davantage).
export async function idsEleves({ q, filtre, tag, etiquette, concerne }: Omit<ParametresEleves, "page">, plafond = 2_000) {
  const maintenant = new Date();
  const [recherche, condition] = await Promise.all([conditionRecherche(q), conditionFiltre(filtre, maintenant, tag)]);
  const lignes = await prisma.user.findMany({
    where: { AND: [ELEVE, recherche, condition, conditionEtiquette(etiquette), conditionConcerne(concerne)] },
    orderBy: { id: "asc" },
    take: plafond + 1,
    select: { id: true },
  });
  return lignes.length > plafond ? null : lignes.map((l) => l.id);
}

// Tags proposés dans « Donner un accès », dans l'ordre d'attribution des couleurs, avec ce qu'ils ouvrent : leurs
// formations, puis « l’accès aux lives » pour un groupe qui le donne (Tag.lives).
export async function tagsAcces() {
  const tags = await prisma.tag.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      cle: true,
      nom: true,
      couleur: true,
      lives: true,
      formations: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { titre: true } },
    },
  });
  return tags.map(({ formations, lives, ...t }) => ({ ...t, ouvre: [...formations.map((f) => f.titre), ...(lives ? ["l’accès aux lives"] : [])] }));
}

// Nombre total d'élèves, quel que soit le tag : distingue « personne encore » de « personne avec ce tag ».
export function nombreEleves() {
  return prisma.user.count({ where: ELEVE });
}

// ---------- « À relancer » : renvoyer l'invitation en masse ----------

// Élèves à relancer : accès actif et jamais connectés (filtre « invitations » de la liste). Un envoi en masse passe par
// Resend, dont l'offre gratuite plafonne à 100 e-mails par jour : 20 relances par jour au plus, prises sur les e-mails
// facultatifs (lib/quota-email.ts), pour qu'il reste toujours de quoi se connecter. Un élève relancé (en masse ou un par
// un) ces 7 derniers jours est laissé de côté : relancer chaque jour la même tête de liste ne servirait à rien.
// Plafond réglable (EMAIL_RELANCES_PAR_JOUR, lib/quota-email.ts).
export { relancesParJour };
export const JOURS_ENTRE_RELANCES = 7;
// Journal de chaque invitation renvoyée (fiche élève) : un par un depuis le menu, ou en masse depuis « À relancer ».
export const ACTIVITE_INVITATION = { une: "invitation.renvoyee", masse: "invitation.relancee" } as const;

function debutJourUtc(instant: Date) {
  const debut = new Date(instant);
  debut.setUTCHours(0, 0, 0, 0);
  return debut;
}

// Relances en masse parties aujourd'hui (jour UTC, celui du quota de Resend), adresses réelles seulement.
export function relancesDuJour(maintenant = new Date()) {
  return prisma.activite.count({
    where: { type: ACTIVITE_INVITATION.masse, createdAt: { gte: debutJourUtc(maintenant) }, user: { email: { not: { endsWith: ".invalid" } } } },
  });
}

// Ce qu'une relance en masse ferait sur la recherche en cours (filtre forcé à « À relancer ») : qui est candidat, qui est
// laissé de côté (relancé ces 7 derniers jours), et qui recevra l'e-mail aujourd'hui (`lot`, les plus anciens inscrits
// d'abord), dans la limite du jour. Le groupe d'accès filtré, s'il y en a un, donne l'accès
// nommé dans l'e-mail ; sinon le premier accès actif.
export async function planRelances({ q, tag, etiquette, concerne }: Omit<ParametresEleves, "page" | "filtre">, maintenant = new Date()) {
  const [recherche, condition] = await Promise.all([conditionRecherche(q), conditionFiltre("invitations", maintenant, tag)]);
  const actif: Prisma.AccesWhereInput = { retireLe: null, OR: [{ fin: null }, { fin: { gt: maintenant } }], ...(tag ? { tag: { cle: tag } } : {}) };
  const [candidats, dejaRelancees, facultatifs] = await Promise.all([
    prisma.user.findMany({
      where: { AND: [ELEVE, recherche, condition, conditionEtiquette(etiquette), conditionConcerne(concerne)] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        email: true,
        activites: {
          where: { type: { in: Object.values(ACTIVITE_INVITATION) }, createdAt: { gt: new Date(maintenant.getTime() - JOURS_ENTRE_RELANCES * JOUR) } },
          select: { id: true },
          take: 1,
        },
        acces: { where: actif, orderBy: { createdAt: "asc" }, take: 1, select: { tagId: true } },
      },
    }),
    relancesDuJour(maintenant),
    facultatifsDuJour(),
  ]);
  const envoyables = candidats.filter((c) => !c.activites.length && c.acces.length);
  const restantJour = Math.max(0, Math.min(relancesParJour() - dejaRelancees, facultatifsParJour() - facultatifs));
  const lot = envoyables.slice(0, restantJour).map((c) => ({ id: c.id, email: c.email, tagId: c.acces[0].tagId }));
  return {
    candidats: candidats.length,
    recents: candidats.length - envoyables.length,
    envoyables: envoyables.length,
    restantJour,
    // Adresses en .invalid du lot (élèves fictifs, en développement) : le lien est créé, l'e-mail ne part pas (lib/email.ts)
    // et la relance ne compte pas dans la limite des jours suivants.
    invalides: lot.filter((c) => c.email.toLowerCase().endsWith(".invalid")).length,
    lot,
  };
}
export type PlanRelances = Awaited<ReturnType<typeof planRelances>>;
