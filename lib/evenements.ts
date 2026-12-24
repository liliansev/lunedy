import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { CouleurTag } from "@/generated/prisma/enums";
import { accesEnCours } from "@/lib/acces-en-cours";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettrePresenceLive } from "@/lib/declencheurs-automatisations";
import { fonctionActive } from "@/lib/fonctions";
import { etatLecon } from "@/lib/formation";
import { filtreLivesEleve, voitLesLives } from "@/lib/public-lives";
import { RAPPEL_AVANT_MS, RAPPEL_ESSAIS } from "@/lib/quota-email";
import { typographie } from "@/lib/typographie";
import { SALLE_PRINCIPALE } from "@/lib/validations/salles";
import { RAISONS_REJOINDRE, type RaisonRejoindre } from "@/lib/validations/espace-offre";

type Lecteur = { id: string; role: "ADMIN" | "ELEVE" };

// Le lien de la visio s'ouvre 15 minutes avant le début et se referme 30 minutes après la fin : « Rejoindre le live » n'est
// proposé qu'entre les deux, et la route /lives/<id>/rejoindre refuse en dehors.
export const LIEN_AVANT_MS = 15 * 60_000;
export const LIEN_APRES_MS = 30 * 60_000;
// Passés : ceux des 90 derniers jours, les plus récents d'abord.
const PASSES_JOURS = 90;

// Qui voit quoi : lib/public-lives.ts (un live à groupes, les élèves de ces groupes ; un live sans groupe, ceux qui ont
// l'accès aux lives). `tags` : les tags auxquels il a un accès actif (vide pour l'administration, qui voit tout sans y
// être inscrite). Null : l'élève n'a aucun accès actif.
// Fonction Lives coupée (lib/fonctions-base.ts) : null pour tous, administration comprise (page des lives, accueil,
// espaces, « Rejoindre », fichiers .ics et flux d'agenda ne trouvent rien).
async function contexteDuLecteur(lecteur: Lecteur): Promise<{ filtre: Prisma.EvenementWhereInput; tags: ReadonlySet<string> } | null> {
  if (!(await fonctionActive("lives"))) return null;
  if (lecteur.role === "ADMIN") return { filtre: {}, tags: new Set() };
  const acces = await accesEnCours(lecteur.id);
  if (!acces.length) return null;
  return { filtre: await filtreLivesEleve(lecteur.id), tags: new Set(acces.map((a) => a.tagId)) };
}

async function filtreEvenements(lecteur: Lecteur): Promise<Prisma.EvenementWhereInput | null> {
  return (await contexteDuLecteur(lecteur))?.filtre ?? null;
}

// « Rejoindre le live » passe toujours par /lives/<id>/rejoindre (app/lives/[id]/rejoindre/route.ts) : la route note la
// présence de l'élève, puis le mène à la visio. Le lien de la visio lui-même n'est plus envoyé au navigateur.
// `salle` : une des salles d'un live qui en a plusieurs (son identifiant, ou SALLE_PRINCIPALE) ; sans elle, la route renvoie
// vers la page des lives, qui propose le choix.
export const lienRejoindre = (id: string, salle?: string) => `/lives/${encodeURIComponent(id)}/rejoindre${salle ? `?salle=${encodeURIComponent(salle)}` : ""}`;

const SELECTION_SALLES_LIVE = {
  orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  select: { id: true, libelle: true, url: true },
} satisfies Prisma.Evenement$sallesArgs;

// Salles d'un live : le lien principal, puis celles que l'admin a ajoutées. Aucune sans lien principal (le formulaire
// l'exige avant d'ajouter une salle).
const sallesDuLive = (e: { lienMeet: string | null; salles: { id: string; libelle: string; url: string }[] }) =>
  e.lienMeet ? [{ id: SALLE_PRINCIPALE, libelle: "Salle principale", url: e.lienMeet }, ...e.salles] : [];

// Espace d'un tag (/espaces/<clé>, lib/espace-offre.ts), ancre d'un live : « Proposer un thème » y mène.
export const lienEspace = (cle: string, evenementId?: string) => `/espaces/${encodeURIComponent(cle)}${evenementId ? `#live-${evenementId}` : ""}`;

// Le lien de la visio est-il ouvert à cet instant (de 15 min avant le début à 30 min après la fin) ?
const lienOuvert = (e: { debut: Date; fin: Date }, maintenant: Date) =>
  maintenant.getTime() >= e.debut.getTime() - LIEN_AVANT_MS && maintenant.getTime() <= e.fin.getTime() + LIEN_APRES_MS;

const selection = {
  id: true,
  titre: true,
  description: true,
  debut: true,
  fin: true,
  lienMeet: true,
  salles: SELECTION_SALLES_LIVE,
  tags: { orderBy: { createdAt: "asc" }, select: { id: true, cle: true, nom: true, couleur: true, themesLives: true } },
  rediffusion: { select: { id: true, slug: true, titre: true, dureeSecondes: true, module: { select: { formation: { select: { slug: true } } } } } },
} satisfies Prisma.EvenementSelect;

// « Me rappeler » (lib/rappels.ts) : aucun rappel demandé, rappel prévu, e-mail parti, ou envoi abandonné après plusieurs échecs.
export type EtatRappel = "aucun" | "prevu" | "envoye" | "echec";

// Plateforme de la visio, nommée d'après l'hôte du lien : l'élève lit « Google Meet » avant que le lien lui soit envoyé
// (le lien lui-même n'arrive qu'à l'ouverture, voir LIEN_AVANT_MS). Hôte inconnu ou lien absent : null.
export function plateformeVisio(lien: string | null) {
  if (!lien) return null;
  let hote: string;
  try {
    hote = new URL(lien).hostname.toLowerCase();
  } catch {
    return null;
  }
  const est = (domaine: string) => hote === domaine || hote.endsWith(`.${domaine}`);
  if (est("meet.google.com")) return "Google Meet";
  if (est("zoom.us")) return "Zoom";
  if (est("teams.microsoft.com") || est("teams.live.com")) return "Microsoft Teams";
  if (est("whereby.com")) return "Whereby";
  return null;
}

export type EvenementAffiche = {
  id: string;
  titre: string;
  description: string | null;
  debut: Date;
  fin: Date;
  tags: { nom: string; couleur: CouleurTag }[];
  etat: "direct" | "a_venir" | "passe";
  // Adresse de « Rejoindre le live » (lienRejoindre), seulement dans la fenêtre d'ouverture du lien de la visio (voir
  // LIEN_AVANT_MS) et quand l'admin l'a renseigné
  rejoindre: string | null;
  // Salles au choix, dans la même fenêtre, quand le live en a plusieurs (sinon vide) ; jamais leurs adresses
  salles: { id: string; libelle: string }[];
  // Live à venir d'un tag qui recueille des thèmes (Tag.themesLives) auquel l'élève est inscrit : « Proposer un thème »
  // mène à l'espace du tag, à l'ancre du live
  proposerTheme: string | null;
  // `ouvreLe` : la rediffusion est dans un module pas encore ouvert pour l'élève
  rediffusion: { href: string; dureeSecondes: number | null; ouvreLe: Date | null } | null;
  // Lives à venir seulement. `modifiable` : le rappel peut encore être demandé ou annulé (plus d'une heure avant).
  rappel: { etat: EtatRappel; envoi: Date; modifiable: boolean } | null;
  // Où se tient le live : « Google Meet », « Zoom »… d'après le lien, « En visio » sinon (voir plateformeVisio).
  lieu: string;
};

type EvenementLu = Prisma.EvenementGetPayload<{ select: typeof selection }>;

// Mise en forme d'un événement pour l'élève (état, lien dans sa fenêtre d'ouverture, rediffusion accessible, rappel).
async function afficher(
  lecteur: Lecteur,
  e: EvenementLu,
  maintenant: Date,
  rappels: Map<string, EtatRappel>,
  inscrit: ReadonlySet<string>,
): Promise<EvenementAffiche> {
  const etat = e.debut <= maintenant && e.fin >= maintenant ? "direct" : e.fin < maintenant ? "passe" : "a_venir";
  const ouvert = lienOuvert(e, maintenant);
  const tagThemes = etat === "a_venir" ? e.tags.find((t) => t.themesLives && inscrit.has(t.id)) : undefined;
  // La rediffusion n'est proposée que si l'élève peut suivre la leçon (publiée, formation accessible) ;
  // dans un module encore fermé, elle est annoncée avec sa date d'ouverture.
  const acces = etat === "passe" && e.rediffusion ? await etatLecon(lecteur, e.rediffusion.id) : null;
  const rediffusion = acces && e.rediffusion ? e.rediffusion : null;
  const envoi = new Date(e.debut.getTime() - RAPPEL_AVANT_MS);
  return {
    id: e.id,
    // Saisis par l'admin : espaces fines avant « : ? ! » et apostrophes typographiques (The French Typography Rule)
    titre: typographie(e.titre),
    description: e.description ? typographie(e.description) : null,
    debut: e.debut,
    fin: e.fin,
    tags: e.tags.map(({ nom, couleur }) => ({ nom, couleur })),
    etat,
    rejoindre: ouvert && e.lienMeet ? lienRejoindre(e.id) : null,
    salles: ouvert && e.lienMeet && e.salles.length ? sallesDuLive(e).map(({ id, libelle }) => ({ id, libelle })) : [],
    proposerTheme: tagThemes ? lienEspace(tagThemes.cle, e.id) : null,
    rediffusion: rediffusion
      ? {
          href: `/formations/${rediffusion.module.formation.slug}/${rediffusion.slug}`,
          dureeSecondes: rediffusion.dureeSecondes,
          ouvreLe: acces?.fermeJusquau ?? null,
        }
      : null,
    rappel: etat === "a_venir" ? { etat: rappels.get(e.id) ?? "aucun", envoi, modifiable: envoi > maintenant } : null,
    lieu: plateformeVisio(e.lienMeet) ?? "En visio",
  };
}

// Rappels demandés par l'élève, par événement
async function rappelsDuLecteur(lecteur: Lecteur, where: Prisma.EvenementWhereInput) {
  const rappels = await prisma.rappelEvenement.findMany({
    where: { userId: lecteur.id, evenement: where },
    select: { evenementId: true, envoyeLe: true, essais: true },
  });
  return new Map(rappels.map((r): [string, EtatRappel] => [r.evenementId, r.envoyeLe ? "envoye" : r.essais >= RAPPEL_ESSAIS ? "echec" : "prevu"]));
}

// `sansAcces` : les lives ne font pas partie des accès de l'élève (aucun accès actif, ou ni l'accès aux lives ni un
// live pour l'un de ses groupes : lib/public-lives.ts), à distinguer d'un programme vide.
// `passes` à faux : l'accueil n'annonce que le direct et le prochain, les lives passés (et l'état de leur rediffusion, lu
// leçon par leçon) ne sont pas lus.
export async function evenementsDuLecteur(lecteur: Lecteur, { passes: avecPasses = true } = {}) {
  const contexte = await contexteDuLecteur(lecteur);
  if (!contexte || !(await voitLesLives(lecteur))) return { aVenir: [], passes: [], sansAcces: true };
  const { filtre } = contexte;
  const maintenant = new Date();
  const [aVenir, passes, rappels] = await Promise.all([
    prisma.evenement.findMany({ where: { AND: [filtre, { fin: { gte: maintenant } }] }, orderBy: { debut: "asc" }, take: 50, select: selection }),
    avecPasses
      ? prisma.evenement.findMany({
          where: { AND: [filtre, { fin: { lt: maintenant, gte: new Date(maintenant.getTime() - PASSES_JOURS * 86_400_000) } }] },
          orderBy: { debut: "desc" },
          take: 20,
          select: selection,
        })
      : [],
    rappelsDuLecteur(lecteur, { fin: { gte: maintenant } }),
  ]);
  const vers = (e: EvenementLu) => afficher(lecteur, e, maintenant, rappels, contexte.tags);
  return { aVenir: await Promise.all(aVenir.map(vers)), passes: await Promise.all(passes.map(vers)), sansAcces: false };
}

// Lives d'un tag que l'élève voit (espace du tag, lib/espace-offre.ts) : tous ceux à venir ou en cours, du plus proche au
// plus lointain, et les `passes` derniers terminés, du plus récent au plus ancien. Mêmes données que la page des lives.
export async function evenementsDuTag(lecteur: Lecteur, tagId: string, { passes: nombrePasses = 30 } = {}) {
  const contexte = await contexteDuLecteur(lecteur);
  if (!contexte) return { aVenir: [], passes: [] };
  const maintenant = new Date();
  const duTag: Prisma.EvenementWhereInput = { AND: [contexte.filtre, { tags: { some: { id: tagId } } }] };
  const [aVenir, passes, rappels] = await Promise.all([
    prisma.evenement.findMany({ where: { AND: [duTag, { fin: { gte: maintenant } }] }, orderBy: { debut: "asc" }, take: 50, select: selection }),
    prisma.evenement.findMany({ where: { AND: [duTag, { fin: { lt: maintenant } }] }, orderBy: { debut: "desc" }, take: nombrePasses, select: selection }),
    rappelsDuLecteur(lecteur, { AND: [duTag, { fin: { gte: maintenant } }] }),
  ]);
  const vers = (e: EvenementLu) => afficher(lecteur, e, maintenant, rappels, contexte.tags);
  return { aVenir: await Promise.all(aVenir.map(vers)), passes: await Promise.all(passes.map(vers)) };
}

// ——— « Rejoindre le live » (app/lives/[id]/rejoindre/route.ts)

// Raisons d'un refus, dites sur la page des lives : le lien s'ouvre 15 min avant, le live est fini (et son lien
// refermé), l'élève ne le voit pas (réservé aux participants d'un autre tag, ou supprimé), ou l'admin n'a pas encore
// renseigné le lien de la visio.
export type IssueRejoindre = { ok: true; lien: string } | { ok: false; raison: RaisonRejoindre | "choisir" };

// Tout retour de la route sur la page des lives (?rejoindre=…) : un refus de rejoindreLive, `choisir` (le live a plusieurs salles), `erreur` (une lecture a
// échoué, rien n'est noté) ou `confirmer` (lien suivi depuis un autre site : l'élève confirme d'un clic, sur la page).
export const RETOURS_REJOINDRE = [...RAISONS_REJOINDRE, "erreur", "confirmer", "choisir"] as const;
export type RetourRejoindre = (typeof RETOURS_REJOINDRE)[number];
export const retourRejoindreSchema = z.enum(RETOURS_REJOINDRE);

// Second essai d'une présence qui ne s'est pas notée, après la réponse : le temps qu'une coupure brève passe.
const PRESENCE_REESSAI_MS = 2000;

// Présence notée une fois : une présence déjà là (second clic, case cochée par l'admin) garde son origine et ne déclenche
// rien. Notée pour la première fois, elle déclenche les automatisations « présent au live »
// (lib/declencheurs-automatisations.ts), écrites avec elle (leur échec ne l'annule pas), appliquées après la réponse.
export async function noterPresence(evenementId: string, userId: string) {
  const evenements = await prisma.$transaction(async (tx) => {
    const { count } = await tx.presenceLive.createMany({ data: [{ evenementId, userId, source: "REJOINDRE" }], skipDuplicates: true });
    return count ? emettrePresenceLive(tx, { type: "LIVE_PRESENT", userId, evenementId }) : [];
  });
  appliquerApresLaReponse(evenements, "lives");
}

// Lien de la visio, s'il est bien une adresse https:// (champ validé à la saisie, relu par prudence avant une redirection).
function adresseVisio(lien: string | null) {
  if (!lien) return null;
  try {
    const url = new URL(lien);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// Mêmes règles que la page des lives (visibilité par les tags, fenêtre d'ouverture du lien) : l'élève rejoint, sa
// présence est notée (PresenceLive, source REJOINDRE ; une présence déjà cochée par l'admin reste la sienne), et la route
// le mène à la visio. L'administration rejoint sans que sa présence soit notée. Une présence qui ne s'enregistre pas
// (base injoignable) n'empêche pas d'entrer : l'élève doit pouvoir suivre le live ; elle est réessayée une fois après la
// réponse (`after`), et l'erreur ne va dans les journaux que si ce second essai échoue aussi.
export async function rejoindreLive(lecteur: Lecteur, evenementId: string, salle: string | null = null, maintenant = new Date()): Promise<IssueRejoindre> {
  const filtre = await filtreEvenements(lecteur);
  const evenement = filtre
    ? await prisma.evenement.findFirst({
        where: { AND: [filtre, { id: evenementId }] },
        select: { id: true, debut: true, fin: true, lienMeet: true, salles: SELECTION_SALLES_LIVE },
      })
    : null;
  if (!evenement) return { ok: false, raison: "reserve" };
  if (!lienOuvert(evenement, maintenant)) return { ok: false, raison: maintenant < evenement.debut ? "pas-encore" : "termine" };
  const salles = sallesDuLive(evenement);
  const choisie = salle ? salles.find((s) => s.id === salle) : salles.length === 1 ? salles[0] : undefined;
  // Plusieurs salles et aucune désignée (ou une salle retirée depuis) : l'élève choisit, rien n'est noté
  if (!choisie && salles.length > 1) return { ok: false, raison: "choisir" };
  const lien = adresseVisio((choisie ?? salles[0])?.url ?? null);
  if (!lien) return { ok: false, raison: "sans-lien" };
  if (lecteur.role !== "ADMIN") {
    try {
      await noterPresence(evenement.id, lecteur.id);
    } catch (erreur) {
      after(async () => {
        await new Promise((fin) => setTimeout(fin, PRESENCE_REESSAI_MS));
        try {
          await noterPresence(evenement.id, lecteur.id);
        } catch (seconde) {
          console.error(`[lives] présence non notée après deux essais (live ${evenement.id}, élève ${lecteur.id})`, erreur, seconde);
        }
      });
    }
  }
  return { ok: true, lien };
}

// Prochain live visible (en cours ou à venir), pour orienter depuis un mois du calendrier sans live.
export async function prochainLive(lecteur: Lecteur) {
  const filtre = await filtreEvenements(lecteur);
  if (!filtre) return null;
  return prisma.evenement.findFirst({
    where: { AND: [filtre, { fin: { gte: new Date() } }] },
    orderBy: { debut: "asc" },
    select: { id: true, debut: true, fin: true },
  });
}

// Un événement visible, pour son fichier .ics
export async function evenementVisible(lecteur: Lecteur, id: string) {
  const filtre = await filtreEvenements(lecteur);
  if (!filtre) return null;
  return prisma.evenement.findFirst({ where: { AND: [filtre, { id }] }, select: { id: true, titre: true, description: true, debut: true, fin: true } });
}

// Flux d'agenda personnel : les événements à venir et ceux des 30 derniers jours.
export async function evenementsDuFlux(lecteur: Lecteur) {
  const filtre = await filtreEvenements(lecteur);
  if (!filtre) return [];
  return prisma.evenement.findMany({
    where: { AND: [filtre, { fin: { gte: new Date(Date.now() - 30 * 86_400_000) } }] },
    orderBy: { debut: "asc" },
    take: 200,
    select: { id: true, titre: true, description: true, debut: true, fin: true },
  });
}

// ——— Administration

// Lives passés montrés par défaut dans l'admin ; « Voir tous les lives passés » les montre tous (PASSES_MAX au plus).
export const PASSES_RECENTS = 5;
const PASSES_MAX = 500;

const SELECTION_ADMIN = {
  id: true,
  titre: true,
  description: true,
  debut: true,
  fin: true,
  lienMeet: true,
  salles: SELECTION_SALLES_LIVE,
  rediffusionLeconId: true,
  tags: { orderBy: { createdAt: "asc" }, select: { cle: true, nom: true, couleur: true } },
  rediffusion: { select: { titre: true } },
  _count: { select: { rappels: true } },
} satisfies Prisma.EvenementSelect;

// Lives de l'admin : tous ceux à venir (le plus proche en tête), puis les passés (le plus récent en tête), les
// PASSES_RECENTS derniers seulement sauf `tousLesPasses`. `totalPasses` : leur nombre réel, pour le lien « Voir tous ».
export async function listeEvenementsAdmin({ tousLesPasses = false }: { tousLesPasses?: boolean } = {}) {
  const maintenant = new Date();
  const [aVenir, passes, totalPasses] = await Promise.all([
    prisma.evenement.findMany({ where: { fin: { gte: maintenant } }, orderBy: { debut: "asc" }, select: SELECTION_ADMIN }),
    prisma.evenement.findMany({
      where: { fin: { lt: maintenant } },
      orderBy: { debut: "desc" },
      take: tousLesPasses ? PASSES_MAX : PASSES_RECENTS,
      select: SELECTION_ADMIN,
    }),
    prisma.evenement.count({ where: { fin: { lt: maintenant } } }),
  ]);
  // Rappels pas encore partis, par live : ce que la suppression d'un live fait perdre aux élèves (un rappel déjà envoyé
  // n'est plus attendu).
  const enAttente = await prisma.rappelEvenement.groupBy({
    by: ["evenementId"],
    where: { envoyeLe: null, evenementId: { in: [...aVenir, ...passes].map((e) => e.id) } },
    _count: { _all: true },
  });
  const attente = new Map(enAttente.map((r) => [r.evenementId, r._count._all]));
  const avecAttente = <T extends { id: string }>(e: T) => ({ ...e, rappelsEnAttente: attente.get(e.id) ?? 0 });
  return { aVenir: aVenir.map(avecAttente), passes: passes.map(avecAttente), totalPasses };
}

// Leçons vidéo proposées comme rediffusion, par formation
export async function leconsVideo() {
  const formations = await prisma.formation.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      titre: true,
      modules: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { lecons: { where: { type: "VIDEO" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true } } },
      },
    },
  });
  return formations.map((f) => ({ formation: f.titre, lecons: f.modules.flatMap((m) => m.lecons) })).filter((f) => f.lecons.length > 0);
}

// Un live du calendrier : mêmes données que la liste (actions comprises : rejoindre, rappel, rediffusion).
export type EvenementDuMois = EvenementAffiche;

// Calendrier : les événements visibles qui commencent entre deux instants (les semaines affichées autour du mois).
export async function evenementsDuMois(lecteur: Lecteur, debut: Date, fin: Date): Promise<EvenementDuMois[]> {
  const contexte = await contexteDuLecteur(lecteur);
  if (!contexte) return [];
  const maintenant = new Date();
  const periode = { debut: { gte: debut, lt: fin } };
  const [evenements, rappels] = await Promise.all([
    prisma.evenement.findMany({ where: { AND: [contexte.filtre, periode] }, orderBy: { debut: "asc" }, take: 200, select: selection }),
    rappelsDuLecteur(lecteur, periode),
  ]);
  return Promise.all(evenements.map((e) => afficher(lecteur, e, maintenant, rappels, contexte.tags)));
}
