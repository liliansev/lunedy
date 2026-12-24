import "server-only";
import { cache } from "react";
import type { CouleurTag, StatutSujet } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { type FormationEleve, formationsDeLEleve, type ProchaineEtape, prochainesEtapes } from "@/lib/catalogue";
import { prisma } from "@/lib/db";
import { type EvenementAffiche, evenementsDuTag, LIEN_APRES_MS, LIEN_AVANT_MS, lienEspace, lienRejoindre } from "@/lib/evenements";
import { fonctionActive } from "@/lib/fonctions";
import { detailsDesFormations } from "@/lib/formation";
import { AUCUN_LIVE } from "@/lib/public-lives";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";
import { CLE_TAG_LAB } from "@/lib/validations/acces";

// Espace du participant à un tag (/espaces/<clé>) : ce que le tag ouvre, vu par un élève qui y a un accès actif. Les
// lives du tag (présence si le tag la suit, thèmes proposés s'il en recueille), ses formations avec l'avancée et la
// leçon à reprendre, les exercices à rendre et leur état, et le sujet de projet quand le tag en demande un. Les réglages
// (suiviPresence, themesLives, sujetProjet, consigneSujet, sujetAvant) sont posés sur le tag par l'admin. Les dates du
// programme et le prix sont sur l'offre, pas ici.

// Un thème que l'élève a proposé pour un live à venir ; `traite` : l'admin l'a lu et marqué traité (il ne se retire plus).
export type ThemePropose = { id: string; texte: string; creeLe: Date; traite: boolean };

// Un live de l'espace : celui de la page des lives (rejoindre, rappel, rediffusion), plus la présence de l'élève (tag
// à présence suivie : vraie ou fausse pour un live commencé, null sinon) et ses thèmes (tag à thèmes, live à venir).
export type LiveEspace = EvenementAffiche & { present: boolean | null; themes: ThemePropose[] | null };

// Une formation du tag, comme sur l'accueil : sa carte (avancée, « Reprendre ») et la leçon à suivre (ou la date du
// prochain module), mêmes règles que les cartes de l'accueil. `repriseIndisponible` : la leçon à suivre n'a pas pu se
// lire ; la carte le dit (« Reprise indisponible ») au lieu de perdre sa ligne en silence.
export type FormationEspace = { formation: FormationEleve; prochaine: ProchaineEtape | null; repriseIndisponible: boolean };

// Exercice à rendre (leçon ATELIER publiée d'une formation du tag) : à faire, déposé et en attente du retour, corrigé, ou
// dans un module pas encore ouvert. L'état suit le dernier dépôt de l'élève (un nouveau dépôt remplace l'ancien).
export type EtatAtelier = "a_faire" | "depose" | "corrige" | "ferme";
export type AtelierEspace = {
  id: string;
  titre: string;
  formation: string;
  href: string;
  etat: EtatAtelier;
  // Dépôt (déposé) ou correction (corrigé) ; ouverture du module (fermé)
  le: Date | null;
  dureeEstimee: number | null;
};

export type SujetEspace = {
  // Consigne de l'admin, en Markdown (rendue comme une leçon)
  consigne: string | null;
  avant: Date | null;
  // La date limite est passée : le sujet ne se dépose ni ne se modifie plus
  depasse: boolean;
  sujet: { texte: string; statut: StatutSujet; commentaire: string | null; traiteLe: Date | null; modifieLe: Date } | null;
  // Modifiable tant qu'il n'est pas validé et que la date limite n'est pas passée
  modifiable: boolean;
};

export type EspaceOffre = {
  tag: { id: string; cle: string; nom: string; couleur: CouleurTag };
  // Le groupe donne l'accès aux lives (Tag.lives) : tous les lives sont alors sur la page des lives, pas ici
  ouvreLesLives: boolean;
  // Présentation de l'offre qui donne ce tag (/offres/<slug>), si elle est publiée : lien discret en tête de l'espace
  presentation: string | null;
  // Nom public de cette offre (« Bootcamp n8n en 5 jours »), pour la phrase de contexte de l'en-tête ; null sans offre publiée
  offre: string | null;
  reglages: { suiviPresence: boolean; themesLives: boolean; sujetProjet: boolean };
  // Le live en cours, sinon le prochain
  prochain: EvenementAffiche | null;
  lives: { aVenir: LiveEspace[]; passes: LiveEspace[] };
  // Tag à présence suivie : lives terminés suivis (présence notée) sur lives terminés du tag
  presence: { suivis: number; passes: number } | null;
  formations: FormationEspace[];
  ateliers: AtelierEspace[];
  sujet: SujetEspace | null;
};

// Le tag `cle` si l'élève y a un accès actif (l'administration aussi : sans accès, l'espace lui est introuvable comme à
// tout élève non inscrit).
export async function tagDuParticipant(userId: string, cle: string, maintenant = new Date()) {
  return prisma.tag.findFirst({
    where: { cle, acces: { some: { userId, ...accesActif(maintenant) } } },
    select: {
      id: true,
      cle: true,
      nom: true,
      couleur: true,
      lives: true,
      suiviPresence: true,
      themesLives: true,
      sujetProjet: true,
      consigneSujet: true,
      sujetAvant: true,
      formations: { where: { statut: "PUBLIEE" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } },
      // Vitrine de l'offre qui donne ce tag (présentation, dates du programme), quand elle est publiée
      offres: { where: { publiee: true }, orderBy: { createdAt: "asc" }, take: 1, select: { slug: true, nom: true } },
    },
  });
}

// Les exercices à rendre des formations du tag, dans l'ordre du programme, avec l'état du dernier dépôt de l'élève.
async function ateliersDesFormations(utilisateur: UtilisateurCourant, formations: FormationEleve[]): Promise<AtelierEspace[]> {
  const details = await detailsDesFormations(
    utilisateur,
    formations.map((f) => f.slug),
  );
  const lecons = formations
    .map((f) => details.get(f.slug))
    .flatMap((d) =>
      d
        ? d.modules.flatMap((m) =>
            m.lecons.filter((l) => l.type === "ATELIER" && !l.brouillon).map((l) => ({ ...l, formation: d, ouvreLe: l.verrouillee ? m.fermeJusquau : null })),
          )
        : [],
    );
  if (!lecons.length) return [];
  const depots = await prisma.depotAtelier.findMany({
    where: { userId: utilisateur.id, leconId: { in: lecons.map((l) => l.id) } },
    orderBy: { createdAt: "desc" },
    select: { leconId: true, statut: true, createdAt: true, corrigeLe: true },
  });
  const dernier = new Map<string, (typeof depots)[number]>();
  for (const d of depots) if (!dernier.has(d.leconId)) dernier.set(d.leconId, d);
  return lecons.map((l): AtelierEspace => {
    const depot = dernier.get(l.id);
    const etat: EtatAtelier = l.verrouillee ? "ferme" : depot?.statut === "CORRIGE" ? "corrige" : depot ? "depose" : "a_faire";
    return {
      id: l.id,
      titre: l.titre,
      formation: l.formation.titre,
      href: `/formations/${l.formation.slug}/${l.slug}`,
      etat,
      le:
        etat === "ferme"
          ? l.ouvreLe
          : etat === "corrige"
            ? (depot?.corrigeLe ?? depot?.createdAt ?? null)
            : etat === "depose"
              ? (depot?.createdAt ?? null)
              : null,
      dureeEstimee: l.dureeEstimee,
    };
  });
}

// L'espace d'un tag pour l'élève, ou null s'il n'y a pas d'accès actif (page introuvable). Mis en cache pour la requête :
// le titre de la page et la page le lisent.
export const espaceDuTag = cache(async (utilisateur: UtilisateurCourant, cle: string): Promise<EspaceOffre | null> => {
  const maintenant = new Date();
  const tag = await tagDuParticipant(utilisateur.id, cle, maintenant);
  if (!tag) return null;

  const idsFormations = new Set(tag.formations.map((f) => f.id));
  const duTag = { tags: { some: { id: tag.id } } };
  const [lives, presences, compte, sujet, toutesFormations] = await Promise.all([
    evenementsDuTag(utilisateur, tag.id),
    tag.suiviPresence
      ? prisma.presenceLive.findMany({ where: { userId: utilisateur.id, evenement: duTag }, select: { evenementId: true } })
      : Promise.resolve([]),
    // Présence : lives terminés du tag, et ceux où l'élève a été noté présent
    tag.suiviPresence
      ? Promise.all([
          prisma.evenement.count({ where: { ...duTag, fin: { lt: maintenant } } }),
          prisma.presenceLive.count({ where: { userId: utilisateur.id, evenement: { ...duTag, fin: { lt: maintenant } } } }),
        ])
      : Promise.resolve(null),
    tag.sujetProjet
      ? prisma.sujetProjet.findUnique({
          where: { tagId_userId: { tagId: tag.id, userId: utilisateur.id } },
          select: { texte: true, statut: true, commentaire: true, traiteLe: true, updatedAt: true },
        })
      : Promise.resolve(null),
    formationsDeLEleve(utilisateur.id),
  ]);

  // Thèmes de l'élève pour les lives à venir du tag (proposés tant que le live n'a pas commencé)
  const aVenirIds = lives.aVenir.filter((e) => e.etat === "a_venir").map((e) => e.id);
  const themes =
    tag.themesLives && aVenirIds.length
      ? await prisma.themeLive.findMany({
          where: { userId: utilisateur.id, evenementId: { in: aVenirIds } },
          orderBy: { createdAt: "asc" },
          select: { id: true, evenementId: true, texte: true, createdAt: true, traiteLe: true },
        })
      : [];

  const presents = new Set(presences.map((p) => p.evenementId));
  const enLive = (e: EvenementAffiche): LiveEspace => ({
    ...e,
    present: tag.suiviPresence && e.etat !== "a_venir" ? presents.has(e.id) : null,
    themes:
      tag.themesLives && e.etat === "a_venir"
        ? themes.filter((t) => t.evenementId === e.id).map((t) => ({ id: t.id, texte: typographie(t.texte), creeLe: t.createdAt, traite: t.traiteLe !== null }))
        : null,
  });

  // Formations du tag que l'élève suit (publiées, accès actif par ce tag), dans l'ordre du tag
  const formations = toutesFormations.filter((f) => idsFormations.has(f.id) && f.acces.etat !== "termine");
  const [etapes, ateliers] = await Promise.all([
    // En échec (null), chaque carte dit « Reprise indisponible » : la page reste utile (lives, sujet, exercices).
    prochainesEtapes(utilisateur, formations).catch((erreur: unknown): Map<string, ProchaineEtape> | null => {
      console.error("[espace] prochaines leçons non lues", tag.cle, erreur);
      return null;
    }),
    ateliersDesFormations(utilisateur, formations),
  ]);

  const depasse = tag.sujetAvant !== null && tag.sujetAvant <= maintenant;
  return {
    tag: { id: tag.id, cle: tag.cle, nom: typographie(tag.nom), couleur: tag.couleur },
    ouvreLesLives: tag.lives,
    presentation: tag.offres[0] ? `/offres/${encodeURIComponent(tag.offres[0].slug)}` : null,
    offre: tag.offres[0]?.nom.trim() ? typographie(tag.offres[0].nom.trim()) : null,
    reglages: { suiviPresence: tag.suiviPresence, themesLives: tag.themesLives, sujetProjet: tag.sujetProjet },
    prochain: lives.aVenir[0] ?? null,
    lives: { aVenir: lives.aVenir.map(enLive), passes: lives.passes.map(enLive) },
    presence: compte ? { passes: compte[0], suivis: compte[1] } : null,
    formations: formations.map((f) => ({ formation: f, prochaine: etapes?.get(f.slug) ?? null, repriseIndisponible: etapes === null })),
    ateliers,
    sujet: tag.sujetProjet
      ? {
          consigne: tag.consigneSujet?.trim() ? tag.consigneSujet : null,
          avant: tag.sujetAvant,
          depasse,
          sujet: sujet
            ? { texte: sujet.texte, statut: sujet.statut, commentaire: sujet.commentaire?.trim() || null, traiteLe: sujet.traiteLe, modifieLe: sujet.updatedAt }
            : null,
          modifiable: sujet?.statut !== "VALIDE" && !depasse,
        }
      : null,
  };
});

// ——— Accueil : carte de l'espace d'un tag

// Après le dernier live, un tag à présence suivie ou à thèmes garde sa carte sur l'accueil pendant 14 jours (le temps
// de voir sa présence), puis la carte s'efface ; l'espace reste ouvert à son adresse.
const APRES_DERNIER_LIVE_MS = 14 * 86_400_000;

// Ce que la carte propose d'abord : rejoindre le live dont le lien est ouvert, déposer le sujet attendu, le revoir
// quand l'équipe l'a demandé, sinon ouvrir l'espace.
export type ActionEspace =
  | { type: "rejoindre"; href: string }
  | { type: "deposer"; href: string }
  | { type: "revoir"; href: string }
  | { type: "ouvrir"; href: string };

export type CarteEspace = {
  cle: string;
  nom: string;
  href: string;
  // Le live en cours, sinon le prochain
  live: { id: string; titre: string; debut: Date; fin: Date; direct: boolean } | null;
  // Lives du tag pour le fil de la couverture (décoratif) : terminés récents, en cours, à venir
  fil: ("fait" | "direct" | "a_venir")[];
  // Sujet de projet : à déposer (avec sa date limite), à revoir, en attente, validé ; null sans sujet demandé
  sujet: { etat: "a_deposer" | "a_revoir" | "en_attente" | "valide"; avant: Date | null } | null;
  action: ActionEspace;
};

// Cartes des espaces sur l'accueil : un tag auquel l'élève a un accès actif (sauf le Lab, qui a sa carte), donné par une
// offre vendue dans le LMS ou réglé en bootcamp (présence, thèmes ou sujet de projet) ; une formation vendue sur le site
// n'en a pas (sa carte de formation suffit). Il faut encore qu'il ait un live à venir ou en cours, ou un sujet de projet
// attendu, ou qu'il suive la présence ou recueille des thèmes et que son dernier live date de moins de 14 jours.
export async function espacesDeLAccueil(userId: string): Promise<CarteEspace[]> {
  const maintenant = new Date();
  const tags = await prisma.tag.findMany({
    where: {
      cle: { not: CLE_TAG_LAB },
      acces: { some: { userId, ...accesActif(maintenant) } },
      OR: [{ offres: { some: {} } }, { suiviPresence: true }, { themesLives: true }, { sujetProjet: true }],
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      cle: true,
      nom: true,
      suiviPresence: true,
      themesLives: true,
      sujetProjet: true,
      sujetAvant: true,
      sujetsProjet: { where: { userId }, select: { statut: true } },
    },
  });
  if (!tags.length) return [];
  const ids = tags.map((t) => t.id);
  const depuis = new Date(maintenant.getTime() - APRES_DERNIER_LIVE_MS);
  // Fonction Lives coupée (lib/fonctions-base.ts) : aucun live sur les cartes
  const livesAllumes = await fonctionActive("lives");
  const evenements = await prisma.evenement.findMany({
    where: { AND: [livesAllumes ? {} : AUCUN_LIVE, { fin: { gte: depuis }, tags: { some: { id: { in: ids } } } }] },
    orderBy: { debut: "asc" },
    take: 200,
    select: { id: true, titre: true, debut: true, fin: true, lienMeet: true, tags: { where: { id: { in: ids } }, select: { id: true } } },
  });

  return tags.flatMap((tag): CarteEspace[] => {
    const lives = evenements.filter((e) => e.tags.some((t) => t.id === tag.id));
    const aVenir = lives.filter((e) => e.fin >= maintenant);
    const sujet = tag.sujetsProjet[0] ?? null;
    const depasse = tag.sujetAvant !== null && tag.sujetAvant <= maintenant;
    const etatSujet = !tag.sujetProjet
      ? null
      : !sujet
        ? "a_deposer"
        : sujet.statut === "A_REVOIR"
          ? "a_revoir"
          : sujet.statut === "VALIDE"
            ? "valide"
            : "en_attente";
    // Un sujet à déposer ou à revoir après la date limite n'est plus attendu (il ne se dépose plus)
    const sujetAttendu = (etatSujet === "a_deposer" || etatSujet === "a_revoir") && !depasse;
    const recent = (tag.suiviPresence || tag.themesLives) && lives.length > 0;
    if (!aVenir.length && !sujetAttendu && !recent) return [];

    const prochain = aVenir[0] ?? null;
    // Même fenêtre que la page des lives (lib/evenements.ts) : « Rejoindre » dès que le lien de la visio est ouvert
    const ouvert =
      prochain !== null &&
      prochain.lienMeet !== null &&
      maintenant.getTime() >= prochain.debut.getTime() - LIEN_AVANT_MS &&
      maintenant.getTime() <= prochain.fin.getTime() + LIEN_APRES_MS;
    const href = lienEspace(tag.cle);
    const action: ActionEspace = ouvert
      ? { type: "rejoindre", href: lienRejoindre(prochain.id) }
      : sujetAttendu
        ? { type: etatSujet === "a_revoir" ? "revoir" : "deposer", href: `${href}#sujet` }
        : { type: "ouvrir", href };
    return [
      {
        cle: tag.cle,
        nom: typographie(tag.nom),
        href,
        live: prochain
          ? { id: prochain.id, titre: typographie(prochain.titre), debut: prochain.debut, fin: prochain.fin, direct: prochain.debut <= maintenant }
          : null,
        fil: lives.map((e) => (e.fin < maintenant ? "fait" : e.debut <= maintenant ? "direct" : "a_venir")),
        sujet: etatSujet ? { etat: etatSujet, avant: tag.sujetAvant } : null,
        action,
      },
    ];
  });
}

// Les espaces de la barre latérale (groupe « Mes espaces ») : les tags auxquels l'élève a un accès actif, hors Lab, réglés
// en bootcamp (présence, thèmes ou sujet de projet), ou donnés par une offre vendue dans le LMS et qui ont leurs propres
// lives (même règle que la vitrine, lib/boutique.ts, aUnEspace). Depuis le 2026-12-05, un groupe qu'une offre ne fait que
// reprendre (une formation, l'accès aux lives) n'a plus d'entrée : la formation est dans « Mes formations », les lives
// dans « Lives ». Une entrée stable, à la différence des cartes de l'accueil, qui suivent l'actualité de l'espace. Une
// lecture par requête (la barre et le tiroir de la leçon l'affichent tous deux).
// Lives coupés dans les réglages (Fonctions) : seul le sujet de projet donne encore une entrée.
export const espacesDuMenu = cache(async (userId: string) => {
  const lives = await fonctionActive("lives");
  return prisma.tag.findMany({
    where: {
      cle: { not: CLE_TAG_LAB },
      acces: { some: { userId, ...accesActif() } },
      OR: lives
        ? [{ offres: { some: {} }, evenements: { some: {} } }, { suiviPresence: true }, { themesLives: true }, { sujetProjet: true }]
        : [{ sujetProjet: true }],
    },
    orderBy: { createdAt: "asc" },
    select: { cle: true, nom: true },
  });
});
