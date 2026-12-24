import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { ModeVente } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { creemActif, creerPaiement, retourApresPaiementCreem, vitrineCreem } from "@/lib/creem";
import { prisma } from "@/lib/db";
import { plateformeVisio } from "@/lib/evenements";
import { fonctionActive } from "@/lib/fonctions";
import { merciDeLOffre, type MerciOffre } from "@/lib/merci";
import { numeroDuModule } from "@/lib/formation";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";
import { CLE_TAG_LAB, finApresJours } from "@/lib/validations/acces";
import { type EtatVentes, etatDesVentes, inscritsParOffre, lireEtatDesVentes } from "@/lib/ventes";

// Catalogue de l'élève connecté : les offres (ce que l'élève achète, modèle Offre) qu'il n'a pas encore, présentées par
// leur vitrine (texte saisi dans l'admin) ; ce qu'une offre comprend se lit sur les tags qu'elle donne : formations
// publiées, lives à venir, exercices à rendre (leçons ATELIER publiées), sans doublon quand deux tags ouvrent la même
// chose. Les inscriptions suivent lib/ventes.ts (fin des inscriptions, places). L'achat passe par /acheter/<formule>,
// qui renvoie vers le lien de paiement Stripe de la formule en désignant le compte (client_reference_id) ; le webhook
// ouvre les accès sur ce compte.

export type FormuleVente = { id: string; mode: ModeVente; prixCentimes: number; nbEcheances: number | null; essaiJours: number | null };

// Un module d'une formation incluse : son titre et sa mesure (leçons publiées, jalons à part, vidéos publiées), mêmes
// règles que le programme (lib/formation.ts) et les cartes de l'accueil (lib/catalogue.ts).
// `optionnel` : module bonus, que l'élève peut passer (lib/lecons-comptees.ts) ; la vitrine le dit sur sa ligne.
export type ModuleInclus = { numero: number; titre: string; lecons: number; jalons: number; dureeVideo: number; optionnel: boolean };

export type FormationIncluse = {
  id: string;
  slug: string;
  titre: string;
  sousTitre: string | null;
  motTitre: string | null;
  surtitre: string | null;
  modules: ModuleInclus[];
  totalLecons: number;
  jalons: number;
  dureeVideo: number;
  // Leçons ATELIER publiées : exercices à rendre, corrigés par l'équipe
  ateliers: number;
  // L'élève la suit déjà (accès actif par un autre tag)
  ouverte: boolean;
  // L'élève l'a suivie, et son accès a pris fin (aucun accès actif) : la vitrine le signale (« Votre accès a pris fin »)
  accesTermine: boolean;
};

// `lieu` : « Google Meet », « Zoom »… d'après le lien de la visio (jamais le lien lui-même), « En visio » sinon.
// `direct` : le live a commencé.
export type LiveInclus = { id: string; titre: string; debut: Date; fin: Date; lieu: string; direct: boolean };

// Espace du participant à un tag (/espaces/<clé>) : un tag de l'offre qui a des lives ou des réglages de bootcamp.
export type EspaceInclus = { cle: string; nom: string };

// Un accès que l'offre donne pour une durée limitée (DureeOffre) : le nom du groupe, la durée en jours, et s'il s'agit de
// l'accès aux lives (Tag.lives).
export type DureeIncluse = { nom: string; jours: number; lives: boolean };

export type OffreBoutique = {
  id: string;
  // Vitrine : nom public, adresse (/offres/<slug>), texte saisi par l'admin, dates annoncées du programme
  slug: string;
  titre: string;
  accroche: string | null;
  presentation: string | null;
  publiee: boolean;
  debut: Date | null;
  fin: Date | null;
  formations: FormationIncluse[];
  lives: LiveInclus[];
  ateliers: number;
  espaces: EspaceInclus[];
  // Formules en vente, dans l'ordre de lecture (paiement unique, en plusieurs fois, à l'année, au mois)
  formules: FormuleVente[];
  ventes: EtatVentes;
  // Accès à durée limitée de l'offre (un paiement unique, ou en plusieurs fois, les ouvre pour cette durée ; un
  // abonnement les ouvre tant qu'il court)
  durees: DureeIncluse[];
  // L'offre donne l'accès aux lives (un groupe « Accès aux lives ») : pour combien de jours, null sans limite
  accesLives: { jours: number | null } | null;
  // Tous ses accès ont une durée : elle se rachète pour prolonger (les jours s'ajoutent à ceux qui restent)
  renouvelable: boolean;
  // Offre renouvelable que l'élève a en cours : la date où son accès prend fin (le premier de ses groupes à finir)
  finAcces: Date | null;
  // Accès actif venu de cette offre : l'élève y est déjà inscrit
  inscrit: boolean;
  // L'élève a déjà tous les tags que l'offre donne (accès actifs, venus d'ailleurs ; pour un groupe à durée limitée,
  // seul un accès sans fin compte : sinon il peut encore prolonger) : rien de neuf à lui vendre
  dejaTout: boolean;
  // L'élève a déjà eu un accès venu de cette offre (Acces.offreId, en cours ou non) : ses formules avec essai lui sont
  // fermées (un essai par offre), les autres restent
  essaiUtilise: boolean;
};

// Paiement unique d'abord (accès à vie), puis en plusieurs fois (moins d'échéances d'abord), puis les abonnements ;
// à mode égal, le moins cher.
const ORDRE_MODE: Record<ModeVente, number> = { UNIQUE: 0, ECHEANCES: 1, ANNUEL: 2, MENSUEL: 3 };
export function trierFormules<F extends FormuleVente>(formules: F[]): F[] {
  return formules.toSorted((a, b) => ORDRE_MODE[a.mode] - ORDRE_MODE[b.mode] || (a.nbEcheances ?? 0) - (b.nbEcheances ?? 0) || a.prixCentimes - b.prixCentimes);
}

const PAR_POSITION = [{ position: "asc" }, { createdAt: "asc" }] satisfies Prisma.FormationOrderByWithRelationInput[];

// Le tag donne un espace au participant : des lives, ou un réglage de bootcamp (présence, thèmes, sujet de projet).
const aUnEspace = (t: { suiviPresence: boolean; themesLives: boolean; sujetProjet: boolean; _count: { evenements: number } }) =>
  t._count.evenements > 0 || t.suiviPresence || t.themesLives || t.sujetProjet;

// Le groupe est-il déjà acquis à l'élève ? Sans durée dans l'offre : un accès actif suffit. Avec une durée : seulement
// un accès actif sans fin (un accès daté se prolonge en rachetant).
const dejaAcquis = (acces: { fin: Date | null }[], date: boolean) => (date ? acces.some((a) => a.fin === null) : acces.length > 0);

function selection(userId: string, maintenant: Date) {
  const actifsDeLEleve = { where: { userId, ...accesActif(maintenant) }, select: { id: true }, take: 1 };
  const actifsDates = { where: { userId, ...accesActif(maintenant) }, select: { id: true, fin: true } };
  return {
    id: true,
    slug: true,
    nom: true,
    accroche: true,
    presentation: true,
    publiee: true,
    debut: true,
    fin: true,
    venteFin: true,
    placesMax: true,
    formules: { where: { enVente: true }, select: { id: true, mode: true, prixCentimes: true, nbEcheances: true, essaiJours: true } },
    acces: actifsDeLEleve,
    // Tous les accès que cette offre a donnés à l'élève, retirés ou terminés compris (essai déjà pris)
    _count: { select: { acces: { where: { userId } } } },
    durees: { select: { tagId: true, jours: true } },
    // Le Lab ne se donne pas par une offre (refusé à l'écriture) : par sûreté, il est écarté ici aussi.
    tags: {
      where: { cle: { not: CLE_TAG_LAB } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        cle: true,
        nom: true,
        suiviPresence: true,
        themesLives: true,
        sujetProjet: true,
        lives: true,
        _count: { select: { evenements: true } },
        acces: actifsDates,
        // Lives à venir ou en cours, que le tag ouvre
        evenements: {
          where: { fin: { gte: maintenant } },
          orderBy: { debut: "asc" },
          select: { id: true, titre: true, debut: true, fin: true, lienMeet: true },
        },
        formations: {
          where: { statut: "PUBLIEE" },
          orderBy: PAR_POSITION,
          select: {
            id: true,
            slug: true,
            titre: true,
            sousTitre: true,
            motTitre: true,
            surtitre: true,
            position: true,
            createdAt: true,
            modules: {
              // Comme pour l'élève inscrit : un module sans leçon publiée n'existe pas.
              where: { lecons: { some: { statut: "PUBLIEE" } } },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: { titre: true, optionnel: true, lecons: { where: { statut: "PUBLIEE" }, select: { type: true, dureeSecondes: true } } },
            },
          },
        },
      },
    },
  } satisfies Prisma.OffreSelect;
}

type OffreLue = Prisma.OffreGetPayload<{ select: ReturnType<typeof selection> }>;
type FormationLue = OffreLue["tags"][number]["formations"][number];

// Texte saisi par l'admin, à la française dès la lecture ; vide : null.
const saisi = (texte: string | null) => (texte?.trim() ? typographie(texte.trim()) : null);

function formationIncluse(f: FormationLue, ouvertes: ReadonlySet<string>, terminees: ReadonlySet<string>): FormationIncluse {
  let numero = 0;
  const modules = f.modules.map((m, i): ModuleInclus => {
    const place = numeroDuModule(m, i, numero);
    numero = place.suite;
    const jalons = m.lecons.filter((l) => l.type === "JALON").length;
    return {
      numero: place.numero,
      optionnel: m.optionnel,
      titre: typographie(m.titre),
      lecons: m.lecons.length - jalons,
      jalons,
      dureeVideo: m.lecons.reduce((total, l) => total + (l.type === "VIDEO" ? (l.dureeSecondes ?? 0) : 0), 0),
    };
  });
  const lecons = f.modules.flatMap((m) => m.lecons);
  return {
    id: f.id,
    slug: f.slug,
    titre: typographie(f.titre),
    sousTitre: saisi(f.sousTitre),
    motTitre: saisi(f.motTitre),
    surtitre: saisi(f.surtitre),
    modules,
    totalLecons: modules.reduce((total, m) => total + m.lecons, 0),
    jalons: modules.reduce((total, m) => total + m.jalons, 0),
    dureeVideo: modules.reduce((total, m) => total + m.dureeVideo, 0),
    ateliers: lecons.filter((l) => l.type === "ATELIER").length,
    ouverte: ouvertes.has(f.id),
    accesTermine: !ouvertes.has(f.id) && terminees.has(f.id),
  };
}

// Formations publiées que l'élève suit déjà (accès actif à l'un de leurs tags), et celles qu'il a suivies sans plus y
// avoir accès (au moins un accès, aucun actif), par identifiant.
async function formationsDeLEleve(userId: string, maintenant: Date) {
  const formations = await prisma.formation.findMany({
    where: { statut: "PUBLIEE", tags: { some: { acces: { some: { userId } } } } },
    select: { id: true, tags: { select: { acces: { where: { userId, ...accesActif(maintenant) }, select: { id: true }, take: 1 } } } },
  });
  const ouvertes = new Set<string>();
  const terminees = new Set<string>();
  for (const f of formations) (f.tags.some((t) => t.acces.length > 0) ? ouvertes : terminees).add(f.id);
  return { ouvertes, terminees };
}

// Sans doublon, dans l'ordre : une formation ou un live ouvert par deux tags de l'offre ne compte qu'une fois.
function uniques<T extends { id: string }>(elements: T[]) {
  return [...new Map(elements.map((e) => [e.id, e])).values()];
}

// Les offres qui répondent à `filtre`, avec ce qu'elles comprennent (l'union de leurs tags), leurs formules en vente,
// l'état de leurs inscriptions (inscrits comptés en une requête, lib/ventes.ts) et la situation de l'élève.
async function lireOffres(userId: string, filtre: Prisma.OffreWhereInput): Promise<OffreBoutique[]> {
  const maintenant = new Date();
  const [offres, { ouvertes, terminees }] = await Promise.all([
    prisma.offre.findMany({ where: filtre, orderBy: { createdAt: "asc" }, select: selection(userId, maintenant) }),
    formationsDeLEleve(userId, maintenant),
  ]);
  if (!offres.length) return [];
  const [inscrits, sansGroupe, livesAllumes] = await Promise.all([
    inscritsParOffre(
      maintenant,
      offres.map((o) => o.id),
    ),
    // Lives ouverts sans groupe précis : ceux que voit un élève qui a l'accès aux lives (lib/public-lives.ts).
    offres.some((o) => o.tags.some((t) => t.lives))
      ? prisma.evenement.findMany({
          where: { fin: { gte: maintenant }, tags: { none: {} } },
          orderBy: { debut: "asc" },
          select: { id: true, titre: true, debut: true, fin: true, lienMeet: true },
        })
      : [],
    // Fonction Lives coupée (lib/fonctions-base.ts) : la vitrine ne parle d'aucun live
    fonctionActive("lives"),
  ]);

  return offres.map((o): OffreBoutique => {
    const formations = uniques(o.tags.flatMap((t) => t.formations))
      .toSorted((a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime())
      .map((f) => formationIncluse(f, ouvertes, terminees));
    const jours = new Map(o.durees.map((d) => [d.tagId, d.jours]));
    const groupeLives = o.tags.filter((t) => t.lives);
    const renouvelable = o.tags.length > 0 && o.tags.every((t) => jours.has(t.id));
    // Fin de l'accès en cours d'une offre renouvelable : par groupe, sa fin la plus lointaine ; la première à tomber.
    const fins = o.tags.map((t) => Math.max(...t.acces.map((a) => a.fin?.getTime() ?? Infinity), -Infinity));
    const finAcces = renouvelable && fins.every(Number.isFinite) ? new Date(Math.min(...fins)) : null;
    // Un accès daté ne montre que les lives qui tombent avant sa fin, comptée depuis aujourd'hui (ou depuis la fin de
    // l'accès en cours, qu'un rachat prolonge) : la vitrine ne promet pas un live auquel l'acheteur n'aurait plus accès.
    const depart = finAcces && finAcces > maintenant ? finAcces : maintenant;
    const avantLaFin = (jours: number | null | undefined) => (e: { debut: Date }) => !jours || e.debut <= finApresJours(depart, jours);
    const joursLives = groupeLives.length > 0 && groupeLives.every((t) => jours.has(t.id)) ? Math.max(...groupeLives.map((t) => jours.get(t.id)!)) : null;
    const lives = uniques([
      ...o.tags.flatMap((t) => t.evenements.filter(avantLaFin(jours.get(t.id)))),
      ...(groupeLives.length ? sansGroupe.filter(avantLaFin(joursLives)) : []),
    ])
      .toSorted((a, b) => a.debut.getTime() - b.debut.getTime())
      .map(
        (e): LiveInclus => ({
          id: e.id,
          titre: typographie(e.titre),
          debut: e.debut,
          fin: e.fin,
          lieu: plateformeVisio(e.lienMeet) ?? "En visio",
          direct: e.debut <= maintenant,
        }),
      );
    return {
      id: o.id,
      slug: o.slug,
      titre: typographie(o.nom.trim()),
      accroche: saisi(o.accroche),
      presentation: o.presentation?.trim() ? o.presentation : null,
      publiee: o.publiee,
      debut: o.debut,
      fin: o.fin,
      formations,
      lives: livesAllumes ? lives : [],
      ateliers: formations.reduce((total, f) => total + f.ateliers, 0),
      espaces: o.tags.filter(aUnEspace).map((t) => ({ cle: t.cle, nom: typographie(t.nom) })),
      formules: trierFormules(o.formules),
      ventes: etatDesVentes(o, inscrits.get(o.id) ?? 0, maintenant),
      durees: o.tags.flatMap((t) => (jours.has(t.id) ? [{ nom: typographie(t.nom), jours: jours.get(t.id)!, lives: t.lives }] : [])),
      // Plusieurs groupes « lives » : sans limite si l'un d'eux l'est, sinon la plus longue durée.
      accesLives: livesAllumes && groupeLives.length ? { jours: joursLives } : null,
      renouvelable,
      finAcces,
      inscrit: o.acces.length > 0,
      dejaTout: o.tags.length > 0 && o.tags.every((t) => dejaAcquis(t.acces, jours.has(t.id))),
      essaiUtilise: o._count.acces > 0,
    };
  });
}

// L'offre se présente encore à l'élève : il n'y est pas inscrit (ou elle se rachète pour prolonger), elle lui apporte
// au moins un tag, et ses inscriptions ne sont pas terminées (une offre complète reste visible, « Complet »).
const aProposer = (o: OffreBoutique) => (!o.inscrit || o.renouvelable) && !o.dejaTout && o.ventes.raison !== "terminees";

// Ouvertes d'abord, puis complètes ; à état égal, le programme qui commence le plus tôt, puis l'ordre de création (tri stable).
function trierOffres(offres: OffreBoutique[]) {
  return offres.toSorted(
    (a, b) => Number(!a.ventes.ouvertes) - Number(!b.ventes.ouvertes) || (a.debut?.getTime() ?? Infinity) - (b.debut?.getTime() ?? Infinity),
  );
}

const EN_VENTE = { publiee: true, archiveeLe: null, formules: { some: { enVente: true } } } satisfies Prisma.OffreWhereInput;

// Y a-t-il quelque chose à vendre ? Le lien « Catalogue » de la navigation de l'élève ne se montre que dans ce cas (la
// page, elle, dit ce qui reste à proposer à cet élève). Mise en cache pour la requête : la barre et le tiroir la lisent.
export const catalogueOuvert = cache(async () => (await prisma.offre.count({ where: EN_VENTE })) > 0);

// Page « Catalogue » et section « À découvrir » de l'accueil : offres publiées, non archivées, qui ont au moins une
// formule en vente.
export async function offresDuCatalogue(userId: string): Promise<OffreBoutique[]> {
  const offres = await lireOffres(userId, EN_VENTE);
  return trierOffres(offres.filter(aProposer));
}

// Vitrine d'une offre (/offres/<slug>), quel que soit l'état de ses inscriptions : la page dit elle-même « Complet »,
// « Inscriptions terminées » ou « Vous êtes inscrit ». L'administration voit aussi une vitrine pas encore publiée
// (aperçu). Mise en cache pour la requête : le titre de la page et la page la lisent.
export const offreDeLaVitrine = cache(async (utilisateur: UtilisateurCourant, slug: string): Promise<OffreBoutique | null> => {
  const [offre] = await lireOffres(utilisateur.id, { slug, ...(utilisateur.role === "ADMIN" ? {} : { publiee: true }) });
  return offre ?? null;
});

// Offres publiées dont un tag ouvre une formation, pour la page de cette formation quand l'élève n'y a pas accès (ou
// plus accès). `formation` : sa présentation, lue dans la première offre. Les offres à proposer d'abord (inscriptions
// ouvertes, puis complètes), celles aux inscriptions terminées ensuite.
export const offresDeLaFormation = cache(async (userId: string, slugFormation: string) => {
  const offres = await lireOffres(userId, {
    publiee: true,
    archiveeLe: null,
    tags: { some: { formations: { some: { slug: slugFormation, statut: "PUBLIEE" } } } },
  });
  const formation = offres.flatMap((o) => o.formations).find((f) => f.slug === slugFormation);
  if (!formation) return null;
  const candidates = offres.filter((o) => !o.inscrit || o.renouvelable);
  return {
    formation,
    aProposer: trierOffres(candidates.filter(aProposer)),
    terminees: candidates.filter((o) => o.ventes.raison === "terminees"),
  };
});

// Offres qui rouvrent une formation dont l'accès a pris fin : publiées, inscriptions ouvertes, au moins une formule en
// vente (la carte de l'accueil et la page de la formation proposent la même action, components/eleve/action-acces-termine.tsx).
export async function offresQuiRouvrent(userId: string, slugFormation: string): Promise<OffreBoutique[]> {
  const offres = await offresDeLaFormation(userId, slugFormation);
  return offres?.aProposer.filter((o) => o.ventes.ouvertes && o.formules.length > 0) ?? [];
}

// Section : achat (/acheter/<formule>)

// Identifiant d'une formule dans l'adresse (même borne que lib/validations/offres.ts).
export const idFormuleSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/);

// Raison d'un retour sur la vitrine (?achat=…), lue par la vitrine, la page d'une formation et l'accueil. `essai` : la
// formule commence par un essai et l'élève a déjà eu un accès venu de l'offre ; `apercu` : l'admin regarde l'espace
// comme un membre (lib/apercu.ts), rien ne s'achète au nom du compte d'aperçu.
export const RETOURS_ACHAT = ["indisponible", "terminees", "complet", "inscrit", "deja", "essai", "apercu"] as const;
export type RetourAchat = (typeof RETOURS_ACHAT)[number];
export const retourAchatSchema = z.enum(RETOURS_ACHAT);

// Lien de paiement d'une formule : un Payment Link Stripe (https://buy.stripe.com/…), rien d'autre.
const lienPaiementSchema = z.url({ protocol: /^https$/, hostname: /^buy\.stripe\.com$/ });
// Stripe n'accepte dans client_reference_id que lettres, chiffres, tirets et soulignés, 200 caractères au plus.
const REFERENCE_CLIENT = /^[A-Za-z0-9_-]{1,200}$/;

// Où envoyer l'élève qui choisit une formule : le lien de paiement Stripe, avec son compte (client_reference_id, que le
// webhook lit pour ouvrir les accès sur ce compte) et son adresse préremplie, ou la vitrine Creem ; sinon un retour sur la vitrine (ou une
// formation de l'offre, ou l'accueil) avec la raison. Refus : aperçu d'un admin ; formule inconnue ou retirée, offre sans
// tag ; élève déjà inscrit à l'offre (sauf offre renouvelable : tous ses accès ont une durée, la racheter prolonge) ;
// élève qui a déjà tous ses tags ; essai déjà pris sur cette offre ; inscriptions fermées (lib/ventes.ts). Une lecture en échec remonte : la route renvoie alors sur l'accueil (?achat=indisponible).
export async function destinationAchat(utilisateur: UtilisateurCourant, formuleId: string): Promise<string> {
  const maintenant = new Date();
  const actifsDeLEleve = { where: { userId: utilisateur.id, ...accesActif(maintenant) }, select: { id: true }, take: 1 };
  const actifsDates = { where: { userId: utilisateur.id, ...accesActif(maintenant) }, select: { id: true, fin: true } };
  const formule = await prisma.formule.findUnique({
    where: { id: formuleId },
    select: {
      enVente: true,
      lienPaiement: true,
      essaiJours: true,
      fournisseur: true,
      creemProduitId: true,
      offre: {
        select: {
          id: true,
          slug: true,
          publiee: true,
          archiveeLe: true,
          creemTest: true,
          acces: actifsDeLEleve,
          _count: { select: { acces: { where: { userId: utilisateur.id } } } },
          durees: { select: { tagId: true } },
          tags: {
            where: { cle: { not: CLE_TAG_LAB } },
            select: { id: true, acces: actifsDates, formations: { where: { statut: "PUBLIEE" }, orderBy: PAR_POSITION, select: { slug: true }, take: 1 } },
          },
        },
      },
    },
  });
  if (!formule) return "/?achat=indisponible";

  const { offre } = formule;
  const premiere = offre.tags.flatMap((t) => t.formations)[0];
  const page = offre.publiee ? `/offres/${offre.slug}` : premiere ? `/formations/${premiere.slug}` : "/";
  const retour = (raison: RetourAchat) => `${page}?achat=${raison}`;
  // En aperçu, l'utilisateur est le compte d'aperçu de l'admin : un paiement l'inscrirait, lui, à l'offre.
  if (utilisateur.apercu) return retour("apercu");
  const dates = new Set(offre.durees.map((d) => d.tagId));
  const renouvelable = offre.tags.length > 0 && offre.tags.every((t) => dates.has(t.id));
  if (offre.acces.length && !renouvelable) return retour("inscrit");
  if (!formule.enVente || offre.archiveeLe || !offre.tags.length) return retour("indisponible");
  if (offre.tags.every((t) => dejaAcquis(t.acces, dates.has(t.id)))) return retour("deja");
  if (formule.essaiJours && offre._count.acces > 0) return retour("essai");
  const ventes = await lireEtatDesVentes(offre.id, maintenant);
  if (!ventes) return "/?achat=indisponible";
  if (ventes.raison) return retour(ventes.raison);

  // Formule vendue par Creem : la vitrine de la boutique quand elle est réglée (CREEM_VITRINE_URL), où l'élève choisit
  // et paie ; le webhook ouvre ensuite les accès sur le compte de l'adresse saisie au paiement. Sans vitrine, et pour
  // une offre de test, la plateforme crée la session de paiement, qui porte le compte de l'élève dans ses métadonnées.
  if (formule.fournisseur === "CREEM") {
    const vitrine = offre.creemTest ? null : vitrineCreem();
    if (vitrine) return vitrine;
    if (!formule.creemProduitId || !creemActif(offre.creemTest)) {
      console.error("[boutique] formule Creem sans produit ou sans clé Creem", formuleId);
      return retour("indisponible");
    }
    const paiement = await creerPaiement({
      produitId: formule.creemProduitId,
      formuleId,
      offreId: offre.id,
      userId: utilisateur.id,
      email: utilisateur.email,
      retour: retourApresPaiementCreem(),
      test: offre.creemTest,
    });
    return paiement.checkout_url;
  }

  const lien = lienPaiementSchema.safeParse(formule.lienPaiement);
  if (!lien.success) {
    console.error("[boutique] lien de paiement inattendu", formuleId, formule.lienPaiement);
    return retour("indisponible");
  }
  const url = new URL(lien.data);
  if (REFERENCE_CLIENT.test(utilisateur.id)) url.searchParams.set("client_reference_id", utilisateur.id);
  else console.error("[boutique] identifiant d'élève refusé par Stripe comme client_reference_id", utilisateur.id);
  url.searchParams.set("prefilled_email", utilisateur.email);
  return url.toString();
}

// Section : retour de paiement (/connexion/bienvenue?session=cs_…)

// Identifiant d'une session de paiement Stripe (Checkout), que le webhook range dans Acces.reference.
// Creem : identifiant de la session de paiement (ch_…), ajouté par Creem au retour (?checkout_id=…), même rôle.
export const sessionPaiementSchema = z.string().regex(/^(cs|ch)_[A-Za-z0-9_]{8,250}$/);

// Les accès ouverts par ce paiement, s'ils existent déjà (le webhook peut arriver après l'élève) : un par tag de l'offre.
// Rend le nom de l'offre (sinon les formations ouvertes, sinon le nom du premier tag), les formations publiées que ces
// tags ouvrent, s'il y a des lives à venir (ou l'accès aux lives), et les espaces de participant (tags avec lives ou réglages de bootcamp).
export async function accesDuPaiement(userId: string, session: string) {
  const maintenant = new Date();
  const acces = await prisma.acces.findMany({
    where: { userId, reference: session, ...accesActif(maintenant) },
    orderBy: { createdAt: "asc" },
    select: {
      offre: { select: { nom: true, merciMessage: true, merciBoutonLibelle: true, merciBoutonUrl: true } },
      tag: {
        select: {
          cle: true,
          nom: true,
          suiviPresence: true,
          themesLives: true,
          sujetProjet: true,
          lives: true,
          _count: { select: { evenements: true } },
          evenements: { where: { fin: { gte: maintenant } }, select: { id: true }, take: 1 },
          formations: { where: { statut: "PUBLIEE" }, orderBy: PAR_POSITION, select: { id: true, slug: true, titre: true } },
        },
      },
    },
  });
  if (!acces.length) return null;
  const tags = acces.map((a) => a.tag);
  const formations = uniques(tags.flatMap((t) => t.formations)).map((f) => ({ slug: f.slug, titre: typographie(f.titre) }));
  const titres = formations.map((f) => f.titre);
  const offre = acces.find((a) => a.offre)?.offre ?? null;
  const nom = offre?.nom.trim()
    ? typographie(offre.nom.trim())
    : titres.length
      ? titres.length > 1
        ? `${titres.slice(0, -1).join(", ")} et ${titres.at(-1)}`
        : titres[0]
      : tags[0].nom;
  return {
    nom,
    formations,
    lives: (await fonctionActive("lives")) && tags.some((t) => t.lives || t.evenements.length > 0),
    espaces: tags.filter(aUnEspace).map((t) => ({ cle: t.cle, nom: typographie(t.nom) })),
    merci: offre ? merciDeLOffre(offre) : null,
  };
}

// Adresse masquée pour la page de bienvenue : la première lettre, trois points (la longueur ne se devine pas), le domaine
// en clair (« a•••@exemple.fr »).
function adresseMasquee(email: string) {
  const arobase = email.lastIndexOf("@");
  if (arobase < 1) return "•••";
  return `${email[0]}•••${email.slice(arobase)}`;
}

// Le paiement n'a encore ouvert aucun accès sur le compte connecté (accesDuPaiement vide) : pourquoi, pour ne pas faire
// attendre l'élève en secondes quand l'attente est ailleurs.
// - `autre_compte` : la session a ouvert ses accès sur un autre compte (adresse saisie au paiement différente, sans
//   client_reference_id) ; son adresse masquée ;
// - `differe` : paiement différé (SEPA) noté par le webhook sur cet élève (Activite `achat.paiement_differe`,
//   `details.session`), l'accès s'ouvrira quand la banque confirmera ;
// - `attente` : rien de connu, le webhook n'est sans doute pas encore passé.
export type SituationPaiement = { etat: "autre_compte"; adresse: string } | { etat: "differe" } | { etat: "attente" };

export async function situationDuPaiement(userId: string, session: string): Promise<SituationPaiement> {
  const [ailleurs, differe] = await Promise.all([
    prisma.acces.findFirst({ where: { reference: session, userId: { not: userId } }, select: { user: { select: { email: true } } } }),
    prisma.activite.findFirst({
      where: { userId, type: "achat.paiement_differe", details: { path: ["session"], equals: session } },
      select: { id: true },
    }),
  ]);
  if (ailleurs) return { etat: "autre_compte", adresse: adresseMasquee(ailleurs.user.email) };
  if (differe) return { etat: "differe" };
  return { etat: "attente" };
}

// Page de bienvenue sans session (lien collé sur le site) : le message après l'achat de l'offre payée par cette session,
// dès que le webhook a ouvert ses accès ; null avant, ou sans message réglé. L'identifiant de session, impossible à
// deviner, ne donne rien d'autre que ce texte public.
export async function merciDeLaSession(session: string): Promise<MerciOffre | null> {
  const acces = await prisma.acces.findFirst({
    where: { reference: session, offreId: { not: null } },
    select: { offre: { select: { merciMessage: true, merciBoutonLibelle: true, merciBoutonUrl: true } } },
  });
  return acces?.offre ? merciDeLOffre(acces.offre) : null;
}
