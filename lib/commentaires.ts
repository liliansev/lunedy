import "server-only";
import { accesActif } from "@/lib/acces";
import { ilYa } from "@/lib/date-relative";
import { SANS_APERCU } from "@/lib/apercu";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { peutSuivreLecon } from "@/lib/formation";
import { supprimerObjet } from "@/lib/r2";
import { VIE_IMAGE_NON_PUBLIEE_MS } from "@/lib/validations/commentaires-images";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// Capture jointe à un message, lue par /api/commentaires/images/<id> (lien signé de 10 min, redonné à chaque lecture).
// Largeur et hauteur lues à l'envoi : la vignette garde sa place avant le chargement.
export type ImageAffichee = { id: string; url: string; largeur: number | null; hauteur: number | null };
export const urlImage = (id: string) => `/api/commentaires/images/${id}`;
const imageAffichee = (i: { id: string; largeur: number | null; hauteur: number | null }): ImageAffichee => ({ ...i, url: urlImage(i.id) });
const IMAGES = { orderBy: { createdAt: "asc" }, select: { id: true, largeur: true, hauteur: true } } as const;

// « Annuler » après la suppression d'un message : il revient tel quel (captures comprises) pendant 15 minutes.
export const DELAI_RESTAURATION_MS = 15 * 60_000;

export type CommentaireAffiche = {
  id: string;
  // id vide : l'auteur a supprimé son compte, sa question reste sous ce nom
  auteur: { id: string | null; nom: string };
  equipe: boolean;
  // Vide pour un commentaire supprimé, gardé seulement s'il a des réponses
  texte: string;
  supprime: boolean;
  secondes: number | null;
  date: string;
  quand: string;
  peutSupprimer: boolean;
  reponses: CommentaireAffiche[];
  // Captures jointes (aucune pour un message supprimé)
  images: ImageAffichee[];
  // Noms des personnes mentionnées à la publication : elles restent en encre pétrole même si elles n'ont plus accès
  mentions?: string[];
};

export type Personne = { id: string; nom: string; equipe: boolean };

// Nom affiché à la place de l'auteur d'un message dont le compte a été supprimé (lib/compte.ts)
export const ANCIEN_ELEVE = "Ancien élève";
const auteurDe = (user: { id: string; name: string } | null) => (user ? { id: user.id, nom: user.name } : { id: null, nom: ANCIEN_ELEVE });

// « à l’instant », « il y a 3 h », « hier », « il y a 5 jours » : la même écriture que la liste des élèves
// (lib/date-relative.ts).
export function quand(date: Date) {
  return ilYa(date);
}

const selection = {
  id: true,
  texte: true,
  equipe: true,
  secondes: true,
  supprimeLe: true,
  createdAt: true,
  user: { select: { id: true, name: true } },
  mentions: { select: { user: { select: { name: true } } } },
  images: IMAGES,
} as const;

// Fil d'une leçon : questions de la plus récente à la plus ancienne, réponses dans l'ordre.
// Un commentaire supprimé disparaît, sauf s'il a des réponses : il reste alors comme « Commentaire supprimé ».
export async function commentairesDeLecon(leconId: string, lecteur: { id: string; role: "ADMIN" | "ELEVE" }): Promise<CommentaireAffiche[]> {
  const questions = await prisma.commentaire.findMany({
    where: { leconId, parentId: null },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { ...selection, reponses: { where: { supprimeLe: null }, orderBy: { createdAt: "asc" }, select: selection } },
  });
  const afficher = (c: (typeof questions)[number] | (typeof questions)[number]["reponses"][number], reponses: CommentaireAffiche[]): CommentaireAffiche => ({
    id: c.id,
    auteur: auteurDe(c.user),
    equipe: c.equipe,
    texte: c.supprimeLe ? "" : c.texte,
    supprime: c.supprimeLe !== null,
    secondes: c.secondes,
    date: c.createdAt.toISOString(),
    quand: quand(c.createdAt),
    peutSupprimer: !c.supprimeLe && (c.user?.id === lecteur.id || lecteur.role === "ADMIN"),
    reponses,
    images: c.supprimeLe ? [] : c.images.map(imageAffichee),
    mentions: c.mentions.map((m) => m.user.name),
  });
  return questions
    .filter((q) => !q.supprimeLe || q.reponses.length > 0)
    .map((q) =>
      afficher(
        q,
        q.reponses.map((r) => afficher(r, [])),
      ),
    );
}

// Personnes qu'on peut mentionner sous une leçon : l'équipe et ceux qui y ont déjà écrit et y ont encore accès
// (un élève remboursé ne reçoit plus d'extraits de la leçon).
export async function personnesMentionnables(leconId: string): Promise<Personne[]> {
  const [equipe, auteurs] = await Promise.all([
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, name: true } }),
    prisma.user.findMany({
      where: {
        role: "ELEVE",
        ...SANS_APERCU,
        commentaires: { some: { leconId, supprimeLe: null } },
        acces: { some: { ...accesActif(), tag: { formations: { some: { modules: { some: { lecons: { some: { id: leconId } } } } } } } } },
      },
      select: { id: true, name: true },
      take: 100,
    }),
  ]);
  return [...equipe.map((p) => ({ id: p.id, nom: p.name, equipe: true })), ...auteurs.map((p) => ({ id: p.id, nom: p.name, equipe: false }))].filter(
    (p) => p.nom.trim() !== "",
  );
}

// ——— Administration

export const FILTRES_COMMENTAIRES = ["a-repondre", "tous"] as const;
export type FiltreCommentaires = (typeof FILTRES_COMMENTAIRES)[number];

// Une question attend l'équipe tant qu'aucune réponse « équipe » n'est venue (et qu'elle n'est pas de l'équipe). Les
// questions d'un compte d'aperçu (lib/apercu.ts, d'avant le refus de publier en aperçu) n'attendent personne ; un auteur
// parti (userId vide) reste compté.
const HORS_APERCU = { OR: [{ userId: null }, { user: SANS_APERCU }] } satisfies Prisma.CommentaireWhereInput;
const SANS_REPONSE_EQUIPE = {
  parentId: null,
  supprimeLe: null,
  equipe: false,
  reponses: { none: { equipe: true, supprimeLe: null } },
  ...HORS_APERCU,
} satisfies Prisma.CommentaireWhereInput;
const QUESTIONS = { parentId: null, supprimeLe: null, equipe: false, ...HORS_APERCU } satisfies Prisma.CommentaireWhereInput;

export async function compteursCommentaires() {
  const [aRepondre, tous] = await Promise.all([prisma.commentaire.count({ where: SANS_REPONSE_EQUIPE }), prisma.commentaire.count({ where: QUESTIONS })]);
  return { "a-repondre": aRepondre, tous } satisfies Record<FiltreCommentaires, number>;
}

// Pour le compteur de la barre latérale admin
export const questionsSansReponse = () => prisma.commentaire.count({ where: SANS_REPONSE_EQUIPE });

export const COMMENTAIRES_PAR_PAGE = 50;

// Une page de la boîte (50 questions) : la plus ancienne sans réponse d'abord, ou la plus récente pour « Toutes ».
// L'identifiant départage deux questions de la même milliseconde, pour qu'aucune ne saute d'une page à l'autre.
export async function boiteCommentaires(filtre: FiltreCommentaires, page = 1) {
  const sens = filtre === "a-repondre" ? "asc" : "desc";
  const questions = await prisma.commentaire.findMany({
    where: filtre === "a-repondre" ? SANS_REPONSE_EQUIPE : QUESTIONS,
    orderBy: [{ createdAt: sens }, { id: sens }],
    skip: (Math.max(1, page) - 1) * COMMENTAIRES_PAR_PAGE,
    take: COMMENTAIRES_PAR_PAGE,
    select: {
      id: true,
      texte: true,
      secondes: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
      lecon: { select: { titre: true, slug: true, module: { select: { formation: { select: { titre: true, slug: true } } } } } },
      images: IMAGES,
      reponses: { where: { supprimeLe: null }, orderBy: { createdAt: "desc" }, select: { equipe: true, createdAt: true, user: { select: { name: true } } } },
    },
  });
  return questions.map((q) => ({
    id: q.id,
    texte: q.texte,
    secondes: q.secondes,
    date: q.createdAt.toISOString(),
    quand: quand(q.createdAt),
    auteur: { ...auteurDe(q.user), email: q.user?.email ?? null },
    lecon: q.lecon.titre,
    formation: q.lecon.module.formation.titre,
    lien: `/formations/${q.lecon.module.formation.slug}/${q.lecon.slug}#commentaire-${q.id}`,
    images: q.images.map(imageAffichee),
    reponses: q.reponses.length,
    derniereReponse: q.reponses[0] ? { nom: q.reponses[0].user?.name ?? ANCIEN_ELEVE, equipe: q.reponses[0].equipe, quand: quand(q.reponses[0].createdAt) } : null,
  }));
}

// ——— Captures

// Clé R2 d'une capture, si ce lecteur peut la voir : son auteur tant qu'elle attend sa publication (aperçu) ; publiée,
// quiconque peut suivre la leçon, et l'administration ; sous un message supprimé, l'auteur et l'administration
// seulement (pendant le délai de rétablissement, le message peut revenir avec elle).
export async function cleImageVisible(id: string, lecteur: { id: string; role: "ADMIN" | "ELEVE" }) {
  const image = await prisma.imageCommentaire.findUnique({
    where: { id },
    select: { cle: true, userId: true, commentaire: { select: { leconId: true, supprimeLe: true } } },
  });
  if (!image) return null;
  const auteur = image.userId === lecteur.id;
  if (!image.commentaire) return auteur ? image.cle : null;
  if (lecteur.role === "ADMIN" || (auteur && image.commentaire.supprimeLe)) return image.cle;
  if (image.commentaire.supprimeLe) return null;
  return (await peutSuivreLecon(lecteur, image.commentaire.leconId)) ? image.cle : null;
}

// R2 d'abord, puis la base : une capture dont l'objet résiste reste en base et sera retentée au passage suivant.
// Renvoie le nombre de captures effacées.
export async function effacerImages(images: { id: string; cle: string }[]) {
  let effacees = 0;
  for (const image of images) {
    try {
      await supprimerObjet(image.cle);
      await prisma.imageCommentaire.deleteMany({ where: { id: image.id } });
      effacees += 1;
    } catch (erreur) {
      console.error(`[commentaires] capture non effacée : ${image.cle}`, erreur);
    }
  }
  return effacees;
}

// Captures à effacer : envoyées il y a plus de 24 h et jamais publiées (elles ne se rattachent plus à un message), ou
// sous un message supprimé depuis plus de 15 minutes, quel qu'en soit l'auteur (passé le délai de rétablissement, le
// message ne reviendra plus). Une capture peut montrer une clé d'API ou un client : elle ne doit pas rester sur R2.
const nonPubliee = (maintenant: number) =>
  ({ commentaireId: null, createdAt: { lt: new Date(maintenant - VIE_IMAGE_NON_PUBLIEE_MS) } }) satisfies Prisma.ImageCommentaireWhereInput;
const sousMessageSupprime = (maintenant: number) =>
  ({ commentaire: { supprimeLe: { lt: new Date(maintenant - DELAI_RESTAURATION_MS) } } }) satisfies Prisma.ImageCommentaireWhereInput;

// Ménage rapide, après la réponse d'un envoi de capture ou d'une suppression de message : les captures périmées de cet
// élève (50 au plus) et celles des messages supprimés de tous (20 au plus). Le tour d'une heure (menageCaptures) fait
// le reste.
export async function menageImages(userId: string) {
  const maintenant = Date.now();
  const [orphelines, supprimees] = await Promise.all([
    prisma.imageCommentaire.findMany({ where: { ...nonPubliee(maintenant), userId }, select: { id: true, cle: true }, take: 50 }),
    prisma.imageCommentaire.findMany({ where: sousMessageSupprime(maintenant), select: { id: true, cle: true }, take: 20 }),
  ]);
  await effacerImages([...orphelines, ...supprimees]);
}

// Tour d'une heure (instrumentation.ts), tous élèves confondus : sans lui, une capture jamais publiée par un élève qui
// ne revient plus resterait sur R2 indéfiniment. Par lots de 100, 20 lots au plus par tour (2 000 captures) ; le
// curseur avance sur l'identifiant, si bien qu'une capture qui résiste ne bloque pas les suivantes (elle est retentée
// au tour d'après).
const LOT_CAPTURES = 100;
const LOTS_PAR_TOUR = 20;
const TOUR_CAPTURES_MS = 60 * 60_000;

export async function menageCaptures(maintenant = Date.now()) {
  const ou = { OR: [nonPubliee(maintenant), sousMessageSupprime(maintenant)] } satisfies Prisma.ImageCommentaireWhereInput;
  let curseur: string | null = null;
  let trouvees = 0;
  let effacees = 0;
  for (let lot = 0; lot < LOTS_PAR_TOUR; lot += 1) {
    const images: { id: string; cle: string }[] = await prisma.imageCommentaire.findMany({
      where: curseur ? { ...ou, id: { gt: curseur } } : ou,
      orderBy: { id: "asc" },
      take: LOT_CAPTURES,
      select: { id: true, cle: true },
    });
    trouvees += images.length;
    effacees += await effacerImages(images);
    if (images.length < LOT_CAPTURES) break;
    curseur = images[images.length - 1]?.id ?? null;
  }
  if (trouvees > effacees) console.error(`[commentaires] ménage des captures : ${trouvees - effacees} sur ${trouvees} non effacée(s), retentées au prochain tour.`);
  else if (effacees) console.info(`[commentaires] ménage des captures : ${effacees} effacée(s).`);
  return { trouvees, effacees };
}

const globale = globalThis as unknown as { tourCaptures?: ReturnType<typeof setInterval> };

export function demarrerMenageCaptures() {
  if (globale.tourCaptures) return;
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("commentaires", menageCaptures);
    } finally {
      enCours = false;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[commentaires] tour de ménage des captures en échec", erreur));
  globale.tourCaptures = setInterval(lancer, TOUR_CAPTURES_MS);
  globale.tourCaptures.unref();
  lancer();
}
