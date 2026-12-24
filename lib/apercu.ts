import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { cleTagSchema } from "@/lib/validations/espace-offre";

// « Afficher en tant que membre » (page d'un groupe d'accès, /admin/groupes/<id>) : l'admin voit l'espace élève
// exactement comme un élève qui n'a que ce tag. Il reste connecté avec son propre compte ; l'espace élève lui est servi
// au nom de son compte d'aperçu, un vrai élève (rôle ELEVE) qui n'a que ce tag. - Compte d'aperçu : un par admin,
// retrouvé par l'adresse tirée de l'identifiant de l'admin (jamais par une valeur du cookie), en .invalid : aucun
// e-mail n'y part (lib/email.ts), personne ne s'y connecte. - Cookie `lms_apercu` : la clé du tag, rien d'autre.
// lib/session.ts ne l'honore que pour un utilisateur réellement connecté en ADMIN, et seulement dans l'espace élève
// (en-tête posé par proxy.ts) : l'administration (/admin, ses actions serveur comprises), « Mon compte » et les routes
// /api voient toujours l'admin réel. - Le compte d'aperçu ne compte nulle part : SANS_APERCU l'écarte des élèves de
// l'admin, des statistiques et des participants d'un tag. « Voir en tant que » un élève précis : même mécanique, avec
// un second compte d'aperçu par admin, le « miroir ». À l'ouverture, le miroir est vidé puis reçoit une copie des accès
// de l'élève (ouverts, terminés et retirés, avec leurs dates), de sa progression et des modules ouverts pour lui :
// l'admin voit sa navigation, ses formations, son avancée et ses lives. Rien n'est lu ni écrit au nom de l'élève : ce
// que l'admin fait en aperçu reste sur le miroir. Non copiés : ses notes privées, ses essais de quiz, ses livrables et
// ses rappels. L'offre d'où vient chaque accès est copiée (le catalogue sait ce que l'élève a déjà acheté) ; les
// inscrits et les participants d'une offre écartent les comptes d'aperçu. - Cookie `lms_apercu` : « eleve:<identifiant>
// » au lieu de la clé d'un groupe (une clé n'a jamais de deux-points). - Marque de l'aperçu : une activité
// `apercu.eleve` du miroir (élève montré, nom), valable 8 h comme le cookie ; elle est effacée par « Revenir à l'admin
// » avec les accès du miroir. « Espace élève » en un clic : le lien du pied de la barre de l'administration ouvre le
// miroir de l'élève de test (eleveDeTest), et garde la page quittée dans le cookie `lms_apercu_retour`, où « Revenir à
// l'admin » ramène (components/apercu/actions.ts, ouvrirEspaceEleve et revenirALAdmin). Arrivée de l'admin : hors
// aperçu, l'accueil de l'espace élève (« / ») le renvoie vers l'Accueil de l'administration (après la connexion, le
// logo, « Accueil ») ; ACCUEIL_ELEVE_ADMIN plus bas.

// Domaine réservé (RFC 2606) : ne reçoit jamais d'e-mail.
export const DOMAINE_APERCU = "@apercu.invalid";
export const COOKIE_APERCU = "lms_apercu";
// Durée du cookie : une demi-journée de travail, puis l'admin revient de lui-même à son propre espace.
export const DUREE_APERCU_SECONDES = 8 * 60 * 60;
// En-tête de requête interne posé par proxy.ts (même nom écrit là-bas : le proxy ne charge pas ce module, qui lit la base).
export const ENTETE_CHEMIN = "x-lms-chemin";
const MOTIF_RETRAIT = "aperçu";

// Adresse en minuscules : les recherches d'élèves par adresse se font en minuscules.
export const emailApercu = (adminId: string) => `apercu-${adminId.toLowerCase()}${DOMAINE_APERCU}`;
// Le miroir (« voir en tant que » un élève) : un autre compte, pour que la progression propre au compte d'aperçu d'un
// groupe ne soit pas remplacée par celle d'un élève. Le point n'existe dans aucun identifiant : pas de collision.
export const emailMiroir = (adminId: string) => `miroir.${adminId.toLowerCase()}${DOMAINE_APERCU}`;
// Une par admin : l'unicité (tag, référence) des accès interdit une même référence pour deux comptes d'aperçu.
const referenceApercu = (adminId: string) => `apercu:${adminId}`;
// Une par accès copié : un élève peut avoir plusieurs accès au même groupe (retiré, puis redonné).
const referenceMiroir = (adminId: string, accesId: string) => `miroir:${adminId}:${accesId}`;
const MARQUE_MIROIR = "apercu.eleve";

// Fragment Prisma réutilisable sur un élève (`user`) : tout le monde sauf les comptes d'aperçu.
// Ex. `prisma.user.count({ where: { role: "ELEVE", ...SANS_APERCU } })`, `acces.findMany({ where: { user: SANS_APERCU } })`.
export const SANS_APERCU = { email: { not: { endsWith: DOMAINE_APERCU } } } satisfies Prisma.UserWhereInput;
// L'inverse : les comptes d'aperçu seulement (ex. leurs accès à effacer avant de supprimer un tag).
export const COMPTES_APERCU = { email: { endsWith: DOMAINE_APERCU } } satisfies Prisma.UserWhereInput;

// Même filtre pour les requêtes SQL écrites à la main : `colonne` désigne l'adresse de l'élève (ex. `u."email"`).
// Pas de joker dans le domaine : % et _ n'y figurent pas.
export const sqlSansApercu = (colonne: string) => Prisma.sql`${Prisma.raw(colonne)} NOT LIKE ${`%${DOMAINE_APERCU}`}`;

// Chemins où l'aperçu ne s'applique jamais, même cookie posé : l'administration et ses actions serveur, « Mon compte »
// (ses actions passent par la session réelle de Better-Auth : adresse, déconnexion) et l'espace jury (/jury, un admin y
// note ses propres passages de juré, sous son vrai compte). Les routes /api, hors du proxy, n'ont
// pas d'en-tête et voient donc l'admin réel ; « api » figure ici par prudence, sans rien garantir de plus (un admin peut
// fabriquer l'en-tête pour ses propres requêtes, sans autre effet que de se voir comme son compte d'aperçu). Chemin décodé
// et ramené à une forme simple avant le test : un doute laisse l'admin réel, jamais l'inverse.
// Deux onglets de « Mon compte » ne font que montrer, sans action serveur ni formulaire : « Accès » et « Attestations »
// (2026-12-11, les attestations y passent depuis « Mes documents », qui suivait l'aperçu). L'aperçu s'y applique, comme
// au reste de l'espace élève : l'admin y voit les accès et les attestations de l'élève regardé (PDF marqués « aperçu »).
// Les autres onglets restent ceux de son propre compte (« Aperçu en pause » dans la bande).
const RACINES_HORS_APERCU = new Set(["admin", "compte", "api", "jury"]);
const ONGLETS_COMPTE_EN_APERCU = new Set(["acces", "attestations"]);

export function cheminHorsApercu(chemin: string) {
  let clair = chemin;
  try {
    clair = decodeURIComponent(chemin);
  } catch {
    return true;
  }
  const segments = clair
    .toLowerCase()
    .split("/")
    .filter((segment) => segment !== "");
  const premier = segments[0] ?? "";
  if (premier === "compte" && segments.length === 2 && ONGLETS_COMPTE_EN_APERCU.has(segments[1])) return false;
  return RACINES_HORS_APERCU.has(premier);
}

// « Mon compte » (/compte et ses onglets) : seule racine de l'espace élève où la page peut rester celle de l'admin en
// aperçu. Sa navigation, elle, garde l'élève regardé (lib/session.ts, utilisateurNavigation) : la barre ne change pas
// d'un onglet à l'autre (relevé du 2026-12-11 dans Aside). Un chemin illisible n'en est pas.
export function cheminDeMonCompte(chemin: string) {
  try {
    return (
      decodeURIComponent(chemin)
        .toLowerCase()
        .split("/")
        .find((segment) => segment !== "") === "compte"
    );
  } catch {
    return false;
  }
}

// Page de l'administration où « Revenir à l'admin » ramène après « Espace élève » : un chemin de /admin (avec sa requête),
// en caractères ASCII visibles, sans « // » ni barre oblique inverse, qui viseraient un autre hôte. Toute autre valeur : le retour d'avant
// (page du groupe d'accès ou fiche de l'élève).
export const COOKIE_RETOUR = "lms_apercu_retour";
export const retourAdminSchema = z
  .string()
  .max(512)
  .regex(/^\/admin(?:[/?][!-~]*)?$/)
  .refine((chemin) => !chemin.includes("//") && !chemin.includes("\\"));
export const estCheminAdmin = (chemin: string | null) => chemin === "/admin" || (chemin?.startsWith("/admin/") ?? false);

// Élève de test, montré par « Espace élève » : ses accès donnés par le script portent la référence «
// eleve-test:<groupe> ». Le plus récent s'il y en a plusieurs (--email), un compte d'élève seulement, jamais un compte
// d'aperçu. Null sans élève de test : l'espace s'ouvre alors comme avant.
const REFERENCE_ELEVE_TEST = "eleve-test:";
export async function eleveDeTest() {
  return prisma.user.findFirst({
    where: { role: "ELEVE", ...SANS_APERCU, acces: { some: { reference: { startsWith: REFERENCE_ELEVE_TEST } } } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
}

// Accueil de l'espace élève (« / ») : l'admin lui-même, hors aperçu, en est renvoyé vers l'Accueil de l'administration
// (2026-12-11, app/(eleve)/page.tsx). Seul « Espace élève » sans élève de test l'y garde, par ce paramètre : l'espace
// s'ouvre alors avec le compte de l'admin, comme avant.
export const ACCUEIL_ELEVE_ADMIN = "/?espace=eleve";
export const resterSurAccueilEleve = (espace: string | string[] | undefined) => espace === "eleve";

export const cleApercuSchema = cleTagSchema;
export const ouvrirApercuSchema = z.object({ tagId: z.string().min(1).max(64) });

// Ce que l'aperçu montre : l'espace d'un membre qui n'a que ce groupe d'accès, ou celui d'un élève précis.
export type CibleApercu = { type: "groupe"; cle: string; nom: string } | { type: "eleve"; id: string; nom: string };
// Valeur du cookie : la clé d'un groupe, ou « eleve:<identifiant> ». Toute autre forme : pas d'aperçu.
const idEleveSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const PREFIXE_ELEVE = "eleve:";
export type DemandeApercu = { type: "groupe"; cle: string } | { type: "eleve"; id: string };
export function lireCookieApercu(valeur: string | undefined): DemandeApercu | null {
  if (!valeur) return null;
  if (valeur.startsWith(PREFIXE_ELEVE)) {
    const id = idEleveSchema.safeParse(valeur.slice(PREFIXE_ELEVE.length));
    return id.success ? { type: "eleve", id: id.data } : null;
  }
  const cle = cleApercuSchema.safeParse(valeur);
  return cle.success ? { type: "groupe", cle: cle.data } : null;
}
export const cookieApercu = (demande: DemandeApercu) => (demande.type === "eleve" ? `${PREFIXE_ELEVE}${demande.id}` : demande.cle);
// La même chose pour la bande et son suivi (components/apercu/suivi-apercu.tsx) : change quand la cible change.
export const signatureCible = (cible: CibleApercu) => (cible.type === "eleve" ? `${PREFIXE_ELEVE}${cible.id}` : cible.cle);
export const voirEnTantQueSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("groupe"), id: z.string().min(1).max(64) }),
  z.object({ type: z.literal("eleve"), id: idEleveSchema }),
]);

export class ErreurApercu extends Error {}

// Refus de ce que le compte d'aperçu ne fait jamais (commentaires, captures, livrables) : components/apercu/messages.ts.
export { REFUS_APERCU } from "@/components/apercu/messages";

export type ApercuLu = { compte: { id: string; nom: string; email: string }; cible: CibleApercu };

// Compte d'aperçu de l'admin et tag montré, ou null. L'aperçu n'existe que si le compte d'aperçu a encore un accès ouvert
// (ni retiré ni expiré) à ce tag : « Revenir à l'admin », les 8 h passées ou un aperçu d'un autre tag (dans un autre
// navigateur de l'admin) le ferment partout, et la bande ne dit jamais un tag pendant que la page en montre un autre.
// Compte qui ne serait plus un élève : pas d'aperçu (il ne donne jamais plus de droits que ceux d'un élève). Appelé par
// lib/session.ts, une fois par requête.
export async function lireApercu(adminId: string, demande: DemandeApercu): Promise<ApercuLu | null> {
  if (demande.type === "eleve") return lireMiroir(adminId, demande.id);
  const acces = await prisma.acces.findFirst({
    where: { user: { email: emailApercu(adminId) }, tag: { cle: demande.cle }, retireLe: null, OR: [{ fin: null }, { fin: { gt: new Date() } }] },
    select: { user: { select: { id: true, name: true, email: true, role: true } }, tag: { select: { cle: true, nom: true } } },
  });
  if (!acces || acces.user.role !== "ELEVE") return null;
  return { compte: { id: acces.user.id, nom: acces.user.name, email: acces.user.email }, cible: { type: "groupe", ...acces.tag } };
}

// Le miroir de l'admin, s'il montre bien cet élève : sa marque (activité `apercu.eleve`) a moins de 8 h et nomme l'élève
// du cookie. Un aperçu d'un autre élève ouvert ailleurs, « Revenir à l'admin » ou les 8 h passées le ferment partout.
const marqueMiroirSchema = z.object({ eleveId: z.string(), nom: z.string() });
async function lireMiroir(adminId: string, eleveId: string): Promise<ApercuLu | null> {
  const compte = await prisma.user.findUnique({
    where: { email: emailMiroir(adminId) },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      activites: {
        where: { type: MARQUE_MIROIR, createdAt: { gt: new Date(Date.now() - DUREE_APERCU_SECONDES * 1000) } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { details: true },
      },
    },
  });
  if (!compte || compte.role !== "ELEVE") return null;
  const marque = marqueMiroirSchema.safeParse(compte.activites[0]?.details);
  if (!marque.success || marque.data.eleveId !== eleveId) return null;
  return { compte: { id: compte.id, nom: compte.name, email: compte.email }, cible: { type: "eleve", id: eleveId, nom: marque.data.nom } };
}

// Prépare le compte d'aperçu pour un tag : créé au besoin (« Aperçu (<prénom de l'admin>) », rôle ELEVE), ses autres
// accès retirés (motif « aperçu »), son accès au tag créé ou rétabli (origine MANUEL, sans offre), et aucun e-mail.
// L'accès finit dans 8 h, comme le cookie : un navigateur fermé sans « Revenir à l'admin » ne le laisse pas ouvert. Le début de l'accès repart d'aujourd'hui : l'ouverture différée des modules (lib/ouverture.ts) est celle d'un
// membre qui arrive. La progression du compte d'aperçu reste d'un aperçu à l'autre. Refus clair : tag inconnu ou archivé.
// Verrou par admin : deux clics rapides (ou deux onglets) ne se marchent pas dessus.
export async function preparerApercu(admin: { id: string; nom: string }, tagId: string) {
  const tag = await prisma.tag.findUnique({ where: { id: tagId }, select: { id: true, cle: true, nom: true, archiveLe: true } });
  if (!tag) throw new ErreurApercu("Ce groupe d’accès n’existe plus. Rechargez la page.");
  if (tag.archiveLe) throw new ErreurApercu("Ce groupe d’accès est archivé\u202f: désarchivez-le pour l’afficher en tant que membre.");

  const email = emailApercu(admin.id);
  const nom = `Aperçu (${admin.nom.trim().split(/\s+/)[0] || "admin"})`;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apercu:${admin.id}`}))`;
    const compte = await tx.user.upsert({
      where: { email },
      // Rôle remis à ELEVE à chaque fois : le compte d'aperçu n'a jamais d'autres droits que ceux d'un élève.
      update: { name: nom, role: "ELEVE" },
      create: { id: randomUUID(), email, name: nom, role: "ELEVE", notifCommentaires: false },
      select: { id: true },
    });
    const maintenant = new Date();
    const fin = new Date(maintenant.getTime() + DUREE_APERCU_SECONDES * 1000);
    const existant = await tx.acces.findFirst({
      where: { userId: compte.id, tagId: tag.id },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    const garde = existant
      ? await tx.acces.update({
          where: { id: existant.id },
          data: { retireLe: null, motifRetrait: null, fin, debut: maintenant },
          select: { id: true },
        })
      : await tx.acces.create({
          data: { userId: compte.id, tagId: tag.id, origine: "MANUEL", reference: referenceApercu(admin.id), debut: maintenant, fin },
          select: { id: true },
        });
    // Tout autre accès encore ouvert (autre tag, ou second accès au même tag) : l'aperçu montre ce tag seul.
    await tx.acces.updateMany({
      where: { userId: compte.id, retireLe: null, id: { not: garde.id } },
      data: { retireLe: maintenant, motifRetrait: MOTIF_RETRAIT },
    });
    // Un aperçu à la fois : le miroir d'un élève montré juste avant ne garde rien.
    const miroir = await tx.user.findUnique({ where: { email: emailMiroir(admin.id) }, select: { id: true } });
    if (miroir) await viderMiroir(tx, miroir.id);
  });
  console.info(`[apercu] ${admin.id} affiche l’espace en tant que membre de « ${tag.nom} » (${tag.cle})`);
  return { cle: tag.cle };
}

// Ce que le miroir garde d'un aperçu à l'autre : rien. Ses accès et sa marque (avec le reste de son activité), puis tout
// ce qu'il a reçu en copie ou écrit lui-même pendant l'aperçu (progression, modules ouverts, essais de quiz, notes,
// rappels de lives, présence du jour, messages de fin réservés).
async function viderMiroir(tx: Prisma.TransactionClient, compteId: string) {
  await tx.activite.deleteMany({ where: { userId: compteId } });
  await tx.visiteJour.deleteMany({ where: { userId: compteId } });
  await tx.messageFin.deleteMany({ where: { userId: compteId } });
  await tx.acces.deleteMany({ where: { userId: compteId } });
  await tx.progression.deleteMany({ where: { userId: compteId } });
  await tx.ouvertureModule.deleteMany({ where: { userId: compteId } });
  await tx.tentativeQuiz.deleteMany({ where: { userId: compteId } });
  await tx.note.deleteMany({ where: { userId: compteId } });
  await tx.rappelEvenement.deleteMany({ where: { userId: compteId } });
}

// Prépare le miroir pour un élève : créé au besoin (au nom de l'élève, rôle ELEVE), vidé, puis rempli d'une copie de
// ses accès (tous, avec début, fin et retrait : un accès terminé se montre terminé), de sa progression et des modules
// ouverts pour lui. Les copies sont des accès MANUEL sans abonnement Stripe (un événement Stripe ne les voit pas) ;
// elles gardent l'offre d'origine, pour que le catalogue montre ce que l'élève voit (« déjà inscrit », « Prolonger ») :
// le comptage des inscrits et la liste des participants d'une offre écartent les comptes d'aperçu (lib/ventes.ts,
// lib/vitrines.ts). Accès fermés marqués déjà traités (finTraiteeLe) : aucun
// « accès terminé » n'est à relever pour eux. Refus clair : élève inconnu, ou compte qui n'est pas un élève (équipe,
// formateur, juré, compte d'aperçu). Même verrou que preparerApercu.
export async function preparerMiroir(admin: { id: string }, eleveId: string) {
  const eleve = await prisma.user.findFirst({
    where: { id: eleveId, role: "ELEVE", ...SANS_APERCU },
    select: {
      id: true,
      name: true,
      enchainementAuto: true,
      // Imprimés sur les attestations en aperçu (« Mes documents »), comme pour l'élève
      societe: true,
      adressePostale: true,
      profilConfirmeLe: true,
      acces: { select: { id: true, tagId: true, offreId: true, debut: true, fin: true, retireLe: true, motifRetrait: true } },
      progressions: { select: { leconId: true, statut: true, positionSecondes: true, etat: true, termineeLe: true, createdAt: true } },
      ouverturesModules: { select: { moduleId: true, createdAt: true } },
    },
  });
  if (!eleve) throw new ErreurApercu("Cet élève n’existe plus, ou son compte n’est pas un compte d’élève.");

  const email = emailMiroir(admin.id);
  const profil = { societe: eleve.societe, adressePostale: eleve.adressePostale, profilConfirmeLe: eleve.profilConfirmeLe };
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apercu:${admin.id}`}))`;
    const compte = await tx.user.upsert({
      where: { email },
      update: { name: eleve.name, role: "ELEVE", enchainementAuto: eleve.enchainementAuto, ...profil },
      create: { id: randomUUID(), email, name: eleve.name, role: "ELEVE", notifCommentaires: false, enchainementAuto: eleve.enchainementAuto, ...profil },
      select: { id: true },
    });
    await viderMiroir(tx, compte.id);
    const maintenant = new Date();
    // Un aperçu à la fois : le compte d'aperçu d'un groupe montré juste avant perd son accès ouvert.
    await tx.acces.updateMany({
      where: { user: { email: emailApercu(admin.id) }, retireLe: null },
      data: { retireLe: maintenant, motifRetrait: MOTIF_RETRAIT },
    });
    if (eleve.acces.length)
      await tx.acces.createMany({
        data: eleve.acces.map((a) => ({
          userId: compte.id,
          tagId: a.tagId,
          offreId: a.offreId,
          origine: "MANUEL" as const,
          reference: referenceMiroir(admin.id, a.id),
          debut: a.debut,
          fin: a.fin,
          retireLe: a.retireLe,
          motifRetrait: a.motifRetrait,
          finTraiteeLe: a.retireLe || (a.fin && a.fin <= maintenant) ? maintenant : null,
        })),
      });
    if (eleve.progressions.length)
      await tx.progression.createMany({
        data: eleve.progressions.map((p) => ({ ...p, etat: p.etat ?? Prisma.JsonNull, userId: compte.id })),
      });
    if (eleve.ouverturesModules.length)
      await tx.ouvertureModule.createMany({ data: eleve.ouverturesModules.map((o) => ({ ...o, userId: compte.id, origine: "aperçu" })) });
    await tx.activite.create({ data: { userId: compte.id, type: MARQUE_MIROIR, details: { eleveId: eleve.id, nom: eleve.name, adminId: admin.id } } });
  });
  console.info(`[apercu] ${admin.id} affiche l’espace en tant que l’élève ${eleve.id}`);
  return { id: eleve.id };
}

// Fin de l'aperçu (« Revenir à l'admin ») : le compte d'aperçu garde sa progression mais plus aucun accès ouvert, pour
// ne compter nulle part, pas même dans les écrans qui ne filtrent pas SANS_APERCU ; le miroir, lui, est vidé (il ne
// garde rien d'un élève). Même verrou que preparerApercu : un « Revenir » et un « Afficher » simultanés (deux onglets)
// passent l'un après l'autre.
export async function terminerApercu(adminId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apercu:${adminId}`}))`;
    const { count } = await tx.acces.updateMany({
      where: { user: { email: emailApercu(adminId) }, retireLe: null },
      data: { retireLe: new Date(), motifRetrait: MOTIF_RETRAIT },
    });
    const miroir = await tx.user.findUnique({ where: { email: emailMiroir(adminId) }, select: { id: true } });
    if (miroir) await viderMiroir(tx, miroir.id);
    return count;
  });
}

// Aperçu en cours pour l'utilisateur réel de la requête : admin connecté, cookie valide, accès d'aperçu encore ouvert.
// Pour les routes /api, hors du proxy, qui voient l'admin réel : elles refusent ainsi ce que l'aperçu ne fait pas
// (REFUS_APERCU) au lieu de l'écrire sur le compte de l'admin. lib/session.ts est chargé à l'appel : il importe ce module.
export async function apercuActif() {
  const { etatApercu } = await import("@/lib/session");
  return (await etatApercu()) !== null;
}
