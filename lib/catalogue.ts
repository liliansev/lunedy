import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import type { CouleurTag, TypeLecon } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { accesEnCours } from "@/lib/acces-en-cours";
import { prisma } from "@/lib/db";
import { type EvenementAffiche, evenementsDuLecteur } from "@/lib/evenements";
import { fonctionActive } from "@/lib/fonctions";
import { type FormationDetail, detailsDesFormations, type LeconDuFil, type ModuleDuFil, numeroDuModule, numeroDuTitre } from "@/lib/formation";
import { compteeDansLaFormation, leconsComptees } from "@/lib/lecons-comptees";
import { debutAccesFormation, fermeJusquau } from "@/lib/ouverture";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";
import { CLE_TAG_LAB } from "@/lib/validations/acces";

// État d'un module sur la couverture : fait, commencé, à venir, ou pas encore ouvert.
export type EtatNoeud = "fait" | "en_cours" | "a_venir" | "ferme";

// Accès de l'élève à une formation (pied de carte, en-tête de la page formation) :
// - a_vie : un accès sans fin (achat, import, accès donné) ;
// - abonnement : l'abonnement du Lab court (sa date de renouvellement n'est pas connue du LMS) ;
// - jusquau : accès daté ou abonnement résilié, qui se ferme à cette date ;
// - termine : plus aucun accès actif ; la progression est conservée. `retire` : le dernier accès a été retiré
//   (remboursement, retrait à la main) avant sa fin, et non arrivé à son terme (components/eleve/etat-acces.ts : le
//   rouge est réservé à ce cas).
export type AccesFormation =
  | { etat: "a_vie" }
  | { etat: "abonnement" }
  | { etat: "jusquau"; fin: Date }
  | { etat: "termine"; le: Date | null; retire: boolean };

export type FormationEleve = {
  id: string;
  slug: string;
  titre: string;
  sousTitre: string | null;
  // Couverture : mot-titre court et surtitre (à défaut, le titre et rien)
  motTitre: string | null;
  surtitre: string | null;
  // Teinte de sa pastille (components/eleve/pastille-formation.tsx) : celle de son plus ancien groupe d'accès
  couleur: CouleurTag | null;
  totalLecons: number;
  terminees: number;
  jalons: number;
  // Somme des vidéos publiées, en secondes (calculée, jamais saisie)
  dureeVideo: number;
  // Un nœud par module, dans l'ordre du programme, avec le numéro que lui donne le programme (lib/formation.ts)
  modules: { numero: number; etat: EtatNoeud }[];
  // Date de la dernière leçon terminée, quand toutes le sont
  termineeLe: Date | null;
  // Leçons publiées pas encore terminées, par genre : ce qui sépare l'élève de l'attestation de fin de formation
  // (onglet Attestations de Mon compte). Exercices : quiz, ateliers et check-lists ; jalons exclus, comme partout.
  restantes: LeconsRestantes;
  acces: AccesFormation;
};

export type LeconsRestantes = { videos: number; exercices: number; textes: number };

const GENRE_RESTANTE: Partial<Record<TypeLecon, keyof LeconsRestantes>> = {
  VIDEO: "videos",
  TEXTE: "textes",
  QUIZ: "exercices",
  ATELIER: "exercices",
  CHECKLIST: "exercices",
};

// Formations publiées que l'élève peut suivre. Les jalons ne comptent pas dans le total.
const suivables = (userId: string) => ({ statut: "PUBLIEE" as const, tags: { some: { acces: { some: { userId, ...accesActif() } } } } });

type AccesLu = { debut: Date; fin: Date | null; retireLe: Date | null; abonnementStripeId: string | null };

// Le meilleur accès l'emporte : un accès à vie avant un abonnement, un abonnement avant un accès daté. Abonnement : le
// Lab, ou tout accès relié à un abonnement Stripe (tag vendu au mois, à l'année ou en plusieurs fois en cours).
function etatAcces(tags: { cle: string; acces: AccesLu[] }[], maintenant: Date): AccesFormation {
  const tous = tags.flatMap((t) => t.acces.map((a) => ({ ...a, lab: t.cle === CLE_TAG_LAB || a.abonnementStripeId !== null })));
  const actifs = tous.filter((a) => !a.retireLe && (!a.fin || a.fin > maintenant));
  if (!actifs.length) {
    // Fin d'un accès : son retrait, ou sa date de fin si elle tombe avant. L'accès qui a fini le dernier dit si la fin
    // est un retrait (retireLe avant la fin prévue) ou le terme normal de l'accès.
    const fins = tous
      .map((a) => {
        const retrait = a.retireLe?.getTime() ?? Infinity;
        const terme = a.fin?.getTime() ?? Infinity;
        return { le: Math.min(retrait, terme), retire: retrait < terme };
      })
      .filter((f) => Number.isFinite(f.le))
      .toSorted((a, b) => b.le - a.le);
    const derniere = fins[0];
    return { etat: "termine", le: derniere ? new Date(derniere.le) : null, retire: derniere?.retire ?? false };
  }
  if (actifs.some((a) => !a.fin && !a.lab)) return { etat: "a_vie" };
  if (actifs.some((a) => !a.fin)) return { etat: "abonnement" };
  return { etat: "jusquau", fin: new Date(Math.max(...actifs.map((a) => a.fin!.getTime()))) };
}

// Texte saisi par l'admin (titre, mot-titre, surtitre), à la française dès la lecture, comme lib/formation.ts ; vide : null.
const saisi = (texte: string | null) => (texte?.trim() ? typographie(texte.trim()) : null);

// Couleur de la pastille d'une formation : son plus ancien groupe d'accès (tags lus du plus ancien au plus récent)
const couleurDeFormation = (tags: { couleur: CouleurTag }[]) => tags[0]?.couleur ?? null;

// Formations publiées dont l'élève a eu un accès un jour : ouvertes d'abord, puis celles dont l'accès est terminé.
async function lireFormations(userId: string, filtre: Prisma.FormationWhereInput = {}): Promise<FormationEleve[]> {
  const maintenant = new Date();
  const formations = await prisma.formation.findMany({
    where: { ...filtre, statut: "PUBLIEE", tags: { some: { acces: { some: { userId } } } } },
    orderBy: { position: "asc" },
    select: {
      id: true,
      slug: true,
      titre: true,
      sousTitre: true,
      motTitre: true,
      surtitre: true,
      tags: {
        orderBy: { createdAt: "asc" },
        select: { cle: true, couleur: true, acces: { where: { userId }, select: { debut: true, fin: true, retireLe: true, abonnementStripeId: true } } },
      },
      modules: {
        // Comme sur la page de la formation : un module sans leçon publiée n'existe pas pour l'élève.
        where: { lecons: { some: { statut: "PUBLIEE" } } },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          titre: true,
          ouvertureJours: true,
          ouvertureLe: true,
          optionnel: true,
          // Ouvert pour cet élève par une automatisation : comme un module commencé
          ouvertures: { where: { userId }, select: { userId: true } },
          lecons: {
            where: { statut: "PUBLIEE" },
            select: { type: true, dureeSecondes: true, progressions: { where: { userId }, select: { statut: true, termineeLe: true } } },
          },
        },
      },
    },
  });

  const lues = formations.map((f): FormationEleve => {
    // Même règle d'ouverture que le programme (lib/formation.ts) : début du plus ancien accès non retiré.
    const debutAcces = debutAccesFormation(f.tags.map((t) => ({ acces: t.acces.filter((a) => !a.retireLe) })));
    const lecons = f.modules.flatMap((m) => m.lecons.map((l) => ({ ...l, optionnel: m.optionnel })));
    // Modules optionnels (bonus) hors du total : la formation est terminée sans eux (lib/lecons-comptees.ts)
    const comptees = lecons.filter(compteeDansLaFormation);
    const faites = comptees.filter((l) => l.progressions[0]?.statut === "TERMINEE");
    const fins = faites.map((l) => l.progressions[0]?.termineeLe?.getTime() ?? 0).filter(Boolean);
    let numero = 0;
    return {
      id: f.id,
      slug: f.slug,
      titre: typographie(f.titre),
      sousTitre: saisi(f.sousTitre),
      motTitre: saisi(f.motTitre),
      surtitre: saisi(f.surtitre),
      couleur: couleurDeFormation(f.tags),
      totalLecons: comptees.length,
      terminees: faites.length,
      jalons: lecons.filter((l) => l.type === "JALON").length,
      dureeVideo: lecons.reduce((total, l) => total + (l.type === "VIDEO" ? (l.dureeSecondes ?? 0) : 0), 0),
      // Les étapes de la formation : les modules optionnels n'en sont pas
      modules: f.modules.flatMap((m, i) => {
        // Même numéro que le programme : celui du titre (« Chapitre 7 », « Module 0 »), sinon le suivant du précédent
        const lu = numeroDuModule(m, i, numero);
        numero = lu.suite;
        if (m.optionnel) return [];
        const commence = m.lecons.some((l) => l.progressions.length > 0);
        const aFaire = m.lecons.filter((l) => l.type !== "JALON");
        const etat: EtatNoeud = fermeJusquau(m, debutAcces, { maintenant, dejaCommence: commence || m.ouvertures.length > 0 })
          ? "ferme"
          : aFaire.length && aFaire.every((l) => l.progressions[0]?.statut === "TERMINEE")
            ? "fait"
            : commence
              ? "en_cours"
              : "a_venir";
        return [{ numero: lu.numero, etat }];
      }),
      termineeLe: comptees.length && faites.length === comptees.length && fins.length ? new Date(Math.max(...fins)) : null,
      restantes: comptees.reduce<LeconsRestantes>(
        (r, l) => {
          const genre = GENRE_RESTANTE[l.type];
          return genre && l.progressions[0]?.statut !== "TERMINEE" ? { ...r, [genre]: r[genre] + 1 } : r;
        },
        { videos: 0, exercices: 0, textes: 0 },
      ),
      acces: etatAcces(f.tags, maintenant),
    };
  });
  return [...lues.filter((f) => f.acces.etat !== "termine"), ...lues.filter((f) => f.acces.etat === "termine")];
}

export const formationsDeLEleve = cache((userId: string): Promise<FormationEleve[]> => lireFormations(userId));

// Formation publiée dont l'accès de l'élève est terminé (ou retiré) : la page de la formation l'annonce au lieu
// d'une page introuvable, avec la progression conservée. Null si l'élève n'y a jamais eu accès, ou y a encore accès.
export async function formationAccesTermine(userId: string, slug: string): Promise<FormationEleve | null> {
  const [formation] = await lireFormations(userId, { slug });
  return formation?.acces.etat === "termine" ? formation : null;
}

// Programme d'une formation dont l'accès de l'élève a pris fin, en lecture seule (page de la formation) : modules et
// leçons publiés avec ce que l'élève a fait. Ni contenu, ni lien, ni ouverture différée : tout est fermé jusqu'à un
// nouvel accès. Les durées sont celles des vidéos (aucune estimation : le texte des leçons n'est plus lu). Vide si
// l'élève n'y a jamais eu accès.
export async function programmeEnLecture(userId: string, slug: string): Promise<ModuleDuFil[]> {
  const formation = await prisma.formation.findFirst({
    where: { slug, statut: "PUBLIEE", tags: { some: { acces: { some: { userId } } } } },
    select: {
      modules: {
        where: { lecons: { some: { statut: "PUBLIEE" } } },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          titre: true,
          optionnel: true,
          lecons: {
            where: { statut: "PUBLIEE" },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              slug: true,
              titre: true,
              type: true,
              dureeSecondes: true,
              progressions: { where: { userId }, select: { statut: true, positionSecondes: true } },
            },
          },
        },
      },
    },
  });
  if (!formation) return [];
  let numero = 0;
  return formation.modules.map((m, i): ModuleDuFil => {
    const duTitre = numeroDuTitre(m.titre);
    const lu = numeroDuModule(m, i, numero);
    numero = lu.suite;
    const lecons = m.lecons.map(
      (l): LeconDuFil => ({
        id: l.id,
        slug: l.slug,
        titre: typographie(l.titre),
        type: l.type,
        dureeSecondes: l.dureeSecondes,
        etat: l.progressions[0]?.statut === "TERMINEE" ? "terminee" : l.progressions[0] ? "en_cours" : "a_venir",
        brouillon: false,
        verrouillee: false,
        bloqueePar: null,
        optionnel: m.optionnel,
        positionSecondes: l.progressions[0]?.positionSecondes ?? 0,
        dureeEstimee: null,
      }),
    );
    const comptees = lecons.filter((l) => l.type !== "JALON");
    const faites = comptees.filter((l) => l.etat === "terminee").length;
    return {
      id: m.id,
      titre: typographie(m.titre),
      lecons,
      termine: comptees.length > 0 && faites === comptees.length,
      fermeJusquau: null,
      ordreImpose: false,
      optionnel: m.optionnel,
      numero: lu.numero,
      numeroDansTitre: duTitre !== null,
      faites,
      comptees: comptees.length,
      dureeSecondes: lecons.reduce((total, l) => total + (l.dureeSecondes ?? 0), 0),
      ouvreLeCourt: null,
      ouvreLeLong: null,
    };
  });
}

// En-tête de la page d'une formation que l'élève peut suivre : couverture, accès et date de la dernière leçon terminée
// (« Terminée le 2 oct. »). L'administration, qui voit tout sans accès, n'a pas d'état d'accès.
export async function enteteDeFormation(userId: string, slug: string) {
  const [formation, derniere] = await Promise.all([
    prisma.formation.findUnique({
      where: { slug },
      select: {
        motTitre: true,
        surtitre: true,
        tags: { select: { cle: true, acces: { where: { userId }, select: { debut: true, fin: true, retireLe: true, abonnementStripeId: true } } } },
      },
    }),
    prisma.progression.aggregate({
      _max: { termineeLe: true },
      where: { userId, statut: "TERMINEE", lecon: leconsComptees({ formation: { slug } }) },
    }),
  ]);
  if (!formation) return null;
  const aEuAcces = formation.tags.some((t) => t.acces.length > 0);
  return {
    motTitre: saisi(formation.motTitre),
    surtitre: saisi(formation.surtitre),
    acces: aEuAcces ? etatAcces(formation.tags, new Date()) : null,
    derniereTermineeLe: derniere._max.termineeLe,
  };
}

// Les mêmes formations, réduites au titre et à l'avancée, pour la barre latérale et le tiroir (A-38) : une seule
// lecture par requête. Mêmes règles que formationsDeLEleve : leçons publiées, jalons et modules optionnels exclus du total.
export const formationsDuMenu = cache(async (userId: string) => {
  const formations = await prisma.formation.findMany({
    where: suivables(userId),
    orderBy: { position: "asc" },
    select: {
      slug: true,
      titre: true,
      motTitre: true,
      tags: { orderBy: { createdAt: "asc" }, take: 1, select: { couleur: true } },
      modules: {
        where: { optionnel: false },
        select: {
          lecons: {
            where: { statut: "PUBLIEE", type: { not: "JALON" } },
            select: { _count: { select: { progressions: { where: { userId, statut: "TERMINEE" } } } } },
          },
        },
      },
    },
  });
  return formations.map(({ modules, tags, ...f }) => {
    const lecons = modules.flatMap((m) => m.lecons);
    return {
      ...f,
      titre: typographie(f.titre),
      motTitre: saisi(f.motTitre),
      couleur: couleurDeFormation(tags),
      totalLecons: lecons.length,
      terminees: lecons.filter((l) => l._count.progressions > 0).length,
    };
  });
});

export async function aUnAccesActif(userId: string) {
  return (await accesEnCours(userId)).length > 0;
}

// Section : Reprendre

// - en_cours : leçon commencée (position de lecture connue pour une vidéo) ;
// - suite : la formation est commencée, voici la prochaine leçon à faire ;
// - debut : rien n'est encore commencé dans cette formation.
export type ModeReprise = "en_cours" | "suite" | "debut";

// Une ligne du panneau « À suivre » de l'affiche : la leçon à reprendre (courante), puis les suivantes du programme.
// `duree` : la vidéo, sinon la durée estimée (lecture, quiz), en secondes. `ouvertureDifferee` : son module n'est pas
// encore ouvert, le seul cas qui porte un cadenas ; fermée par l'ordre des leçons, elle garde l'icône de son type.
export type LeconASuivre = {
  slug: string;
  titre: string;
  type: TypeLecon;
  duree: number | null;
  courante: boolean;
  verrouillee: boolean;
  ouvertureDifferee: boolean;
};

export type Reprise = {
  mode: ModeReprise;
  // Aucune leçon commencée dans aucune formation : premier passage de l'élève
  premiereFois: boolean;
  // `resteSecondes` : temps qu'il reste dans la formation (voir tempsRestant), pour « 5 / 7 · 71 % · reste 49 min ».
  // `couleur` et `motTitre` : la pastille de la formation (components/eleve/pastille-formation.tsx), connues sur l'accueil
  formation: {
    slug: string;
    titre: string;
    totalLecons: number;
    terminees: number;
    resteSecondes: number;
    couleur?: CouleurTag | null;
    motTitre?: string | null;
  };
  lecon: {
    slug: string;
    titre: string;
    type: TypeLecon;
    // Numéro du module tel que le programme l'affiche, rang de la leçon dans le module (jalons non comptés)
    module: number;
    rang: number;
    // « Chapitre 3 » quand le titre du module le dit, sinon « Module 3 » ; leçons comptées du module (« sur 5 »)
    libelleModule: string;
    sur: number;
    dureeVideo: number | null;
    positionSecondes: number;
    // Durée estimée d'une leçon sans vidéo (lecture, quiz, atelier), en secondes
    dureeEstimee: number | null;
  };
  // La leçon à reprendre et les deux suivantes (jalons à part)
  aSuivre: LeconASuivre[];
};

// Mot qui précède le numéro dans le titre importé (« Chapitre 7 : Les APIs ») : l'affiche dit « Chapitre 3 » comme le programme.
const MOT_DU_MODULE = /^[^\p{L}\p{N}]*(module|chapitre|partie|semaine|étape)\s*\d/iu;
function libelleDuModule(titre: string, numero: number) {
  const mot = titre.match(MOT_DU_MODULE)?.[1];
  return `${mot ? mot.charAt(0).toUpperCase() + mot.slice(1).toLowerCase() : "Module"} ${numero}`;
}

// Temps qu'il reste dans une formation ou un module, en secondes : la durée des leçons pas terminées (vidéo, sinon la
// durée estimée du programme), moins ce qui est déjà vu d'une vidéo commencée. Les modules pas encore ouverts comptent :
// c'est ce qu'il reste à faire. Une leçon sans durée connue (check-list) ne compte pour rien, on n'invente pas.
// `sansBonus` : temps de la formation, sans les modules optionnels (pas « à faire ») ; sans lui, toutes les leçons
// données comptent (temps d'un module, bonus compris).
export function tempsRestant(lecons: LeconDuFil[], { sansBonus = false } = {}) {
  return lecons.reduce((total, l) => {
    if (l.type === "JALON" || (sansBonus && l.optionnel) || l.etat === "terminee") return total;
    const duree = l.dureeSecondes ?? l.dureeEstimee ?? 0;
    const vu = l.type === "VIDEO" && l.etat === "en_cours" ? Math.min(l.positionSecondes, duree) : 0;
    return total + duree - vu;
  }, 0);
}

// Leçon à reprendre dans une formation : `leconId` si elle est donnée, ouverte et pas finie, sinon la prochaine
// leçon du programme (lib/formation.ts : la leçon commencée, sinon la première à faire). Null si plus rien n'est ouvert.
function repriseDans(detail: FormationDetail, leconId?: string): Omit<Reprise, "premiereFois"> | null {
  const toutes = detail.modules.flatMap((m) => {
    const comptees = m.lecons.filter((x) => x.type !== "JALON");
    return m.lecons.map((l) => ({
      ...l,
      // Numéro affiché par le programme (lib/formation.ts)
      module: m.numero,
      libelleModule: m.optionnel ? "Bonus" : libelleDuModule(m.titre, m.numero),
      sur: comptees.length,
      rang: comptees.findIndex((x) => x.id === l.id) + 1,
      ouvertureDifferee: m.fermeJusquau !== null,
    }));
  });
  const visee = leconId ? toutes.find((l) => l.id === leconId && !l.verrouillee && l.etat !== "terminee") : undefined;
  const cible = visee ?? (detail.prochaine ? toutes.find((l) => l.slug === detail.prochaine?.slug) : undefined);
  if (!cible) return null;
  // La leçon à reprendre, puis les deux suivantes qui restent à faire : une leçon déjà terminée plus loin dans le
  // programme (faite dans le désordre) n'est pas « à suivre » (NOUVEAU-A-H-2).
  // Un module optionnel n'est « à suivre » que pour l'élève qui y est déjà (la leçon à reprendre en fait partie).
  const aSuivre = toutes
    .slice(toutes.indexOf(cible))
    .filter((l) => l.type !== "JALON" && (l.id === cible.id || (l.etat !== "terminee" && (!l.optionnel || cible.optionnel))))
    .slice(0, 3)
    .map((l) => ({
      slug: l.slug,
      titre: l.titre,
      type: l.type,
      duree: l.dureeSecondes ?? l.dureeEstimee,
      courante: l.id === cible.id,
      verrouillee: l.verrouillee,
      ouvertureDifferee: l.ouvertureDifferee,
    }));

  const enCours = cible.etat === "en_cours";
  const commencee = detail.terminees > 0 || toutes.some((l) => l.etat !== "a_venir");

  return {
    mode: enCours ? "en_cours" : commencee ? "suite" : "debut",
    formation: {
      slug: detail.slug,
      titre: detail.titre,
      totalLecons: detail.totalLecons,
      terminees: detail.terminees,
      resteSecondes: tempsRestant(toutes, { sansBonus: true }),
    },
    lecon: {
      slug: cible.slug,
      titre: cible.titre,
      type: cible.type,
      module: cible.module,
      rang: Math.max(cible.rang, 1),
      libelleModule: cible.libelleModule,
      sur: Math.max(cible.sur, 1),
      dureeVideo: cible.type === "VIDEO" ? cible.dureeSecondes : null,
      positionSecondes: enCours ? cible.positionSecondes : 0,
      // La même estimation que le programme (lib/formation.ts) : la carte et le programme disent la même durée.
      dureeEstimee: cible.dureeEstimee,
    },
    aSuivre,
  };
}

// Le programme de chaque formation ouverte à l'élève : la carte « Reprendre » et le pied des cartes de l'accueil le
// demandent tous deux pour la même liste, lue une fois par requête (lib/formation.ts).
function detailsOuverts(utilisateur: UtilisateurCourant, formations: FormationEleve[]) {
  return detailsDesFormations(
    utilisateur,
    formations.filter((f) => f.acces.etat !== "termine").map((f) => f.slug),
  );
}

// Carte « Reprendre » de l'accueil : la leçon en cours suivie le plus récemment, toutes formations confondues, à la
// seconde où l'élève l'a laissée ; à défaut, la prochaine leçon de la formation suivie en dernier, puis d'une autre
// formation commencée, puis la première d'une formation pas encore commencée. Null quand tout est fait (ou que les
// modules restants ne sont pas encore ouverts).
export async function repriseDeLEleve(utilisateur: UtilisateurCourant, formations: FormationEleve[]): Promise<Reprise | null> {
  const ouvertes = formations.filter((f) => f.acces.etat !== "termine");
  if (!ouvertes.length) return null;
  const suivie = {
    userId: utilisateur.id,
    lecon: { statut: "PUBLIEE" as const, type: { not: "JALON" as const }, module: { formation: suivables(utilisateur.id) } },
  };
  const [enCours, recente, details] = await Promise.all([
    prisma.progression.findFirst({ where: { ...suivie, statut: "EN_COURS" }, orderBy: { updatedAt: "desc" }, select: { leconId: true } }),
    prisma.progression.findFirst({ where: suivie, orderBy: { updatedAt: "desc" }, select: { leconId: true } }),
    detailsOuverts(utilisateur, formations),
  ]);
  const derniere = enCours ?? recente;
  const slugDerniere = derniere && [...details.values()].find((d) => d.modules.some((m) => m.lecons.some((l) => l.id === derniere.leconId)))?.slug;
  // La formation de la dernière leçon suivie d'abord, puis les autres pas finies dans l'ordre du catalogue.
  const candidates = [
    ...ouvertes.filter((f) => f.slug === slugDerniere),
    ...ouvertes.filter((f) => f.slug !== slugDerniere && f.terminees < f.totalLecons).sort((a, b) => Number(b.terminees > 0) - Number(a.terminees > 0)),
  ].slice(0, 3);

  for (const candidate of candidates) {
    const detail = details.get(candidate.slug);
    if (!detail) continue;
    const reprise = repriseDans(detail, candidate.slug === slugDerniere ? derniere?.leconId : undefined);
    if (reprise) return { ...reprise, formation: { ...reprise.formation, couleur: candidate.couleur, motTitre: candidate.motTitre }, premiereFois: !derniere };
  }
  return null;
}

// Reprise sur la page d'une formation : sa leçon commencée ou sa prochaine leçon.
export function repriseDeLaFormation(detail: FormationDetail): Reprise | null {
  const reprise = repriseDans(detail);
  return reprise ? { ...reprise, premiereFois: false } : null;
}

// Section : prochaine leçon de chaque formation (pied des cartes de l'accueil)

// La leçon que le programme propose ensuite (lib/formation.ts, `prochaine` : la leçon commencée, sinon la première à
// faire), ou, quand tout ce qui est ouvert est fait, la date d'ouverture du prochain module. `duree` comme le programme.
export type ProchaineEtape = { lecon: { slug: string; titre: string; type: TypeLecon; duree: number | null } } | { ouvreLe: Date };

// Pour chaque formation ouverte et pas finie de l'élève, sa prochaine étape, par slug. Une formation dont le programme
// manque (échec noté par lib/formation.ts) n'a simplement pas de prochaine étape (la carte garde son pied habituel).
export async function prochainesEtapes(utilisateur: UtilisateurCourant, formations: FormationEleve[]): Promise<Map<string, ProchaineEtape>> {
  const visees = formations.filter((f) => f.acces.etat !== "termine" && f.terminees < f.totalLecons);
  if (!visees.length) return new Map();
  const details = await detailsOuverts(utilisateur, formations);
  const lues = visees.map((f): [string, ProchaineEtape | null] => {
    const detail = details.get(f.slug);
    if (!detail) return [f.slug, null];
    const lecon = detail.prochaine ? detail.modules.flatMap((m) => m.lecons).find((l) => l.slug === detail.prochaine?.slug) : undefined;
    if (lecon) return [f.slug, { lecon: { slug: lecon.slug, titre: lecon.titre, type: lecon.type, duree: lecon.dureeSecondes ?? lecon.dureeEstimee } }];
    const ferme = detail.modules.find((m) => m.fermeJusquau && !m.termine)?.fermeJusquau;
    return [f.slug, ferme ? { ouvreLe: ferme } : null];
  });
  return new Map(lues.filter((x): x is [string, ProchaineEtape] => x[1] !== null));
}

// Section : ce qui reste dans une formation (carte collante de la page de la formation)

export type CeQuiReste = {
  // Temps et nombre de leçons qui restent (jalons non comptés), modules pas encore ouverts compris
  resteSecondes: number;
  lecons: number;
  // Ateliers ouverts pas encore rendus, et ateliers rendus qui attendent le retour de l'équipe (dernier dépôt pas corrigé)
  aRendre: { slug: string; titre: string }[];
  enCorrection: { slug: string; titre: string }[];
  // Prochain jalon pas encore atteint, et le nombre de leçons qui restent avant lui
  jalon: { slug: string; titre: string; avant: number; verrouille: boolean } | null;
  // Prochain live (en cours ou à venir) dont un tag ouvre cette formation, parmi ceux que l'élève voit
  live: { id: string; titre: string; debut: Date; fin: Date; direct: boolean } | null;
};

export async function ceQuiReste(utilisateur: UtilisateurCourant, detail: FormationDetail): Promise<CeQuiReste> {
  const toutes = detail.modules.flatMap((m) => m.lecons);
  const ateliers = toutes.filter((l) => l.type === "ATELIER");
  const maintenant = new Date();
  // Visibilité d'un live (lib/evenements.ts) : un tag auquel l'élève a un accès actif ; l'administration voit tout.
  const visible: Prisma.EvenementWhereInput =
    utilisateur.role === "ADMIN" ? {} : { tags: { some: { acces: { some: { userId: utilisateur.id, ...accesActif(maintenant) } } } } };
  const [depots, live, livesAllumes] = await Promise.all([
    ateliers.length
      ? prisma.depotAtelier.findMany({
          // Un nouveau dépôt remplace celui qui attendait encore un retour : un dépôt DEPOSE est le dernier, pas encore corrigé.
          where: { userId: utilisateur.id, statut: "DEPOSE", leconId: { in: ateliers.map((a) => a.id) } },
          select: { leconId: true },
        })
      : [],
    prisma.evenement.findFirst({
      where: { AND: [visible, { fin: { gte: maintenant } }, { tags: { some: { formations: { some: { id: detail.id } } } } }] },
      orderBy: { debut: "asc" },
      select: { id: true, titre: true, debut: true, fin: true },
    }),
    // Lives coupés dans les réglages (Fonctions) : pas de prochain live
    fonctionActive("lives"),
  ]);
  const deposes = new Set(depots.map((d) => d.leconId));
  // Modules optionnels (bonus) à part : ni leçons qui restent, ni livrable à rendre, ni prochain jalon
  const restantes = toutes.filter((l) => compteeDansLaFormation(l) && l.etat !== "terminee");
  const iJalon = toutes.findIndex((l) => l.type === "JALON" && !l.optionnel && l.etat !== "terminee");
  const jalon = iJalon === -1 ? null : toutes[iJalon];
  return {
    resteSecondes: tempsRestant(toutes, { sansBonus: true }),
    lecons: restantes.length,
    aRendre: ateliers.filter((a) => !a.optionnel && a.etat !== "terminee" && !a.verrouillee && !deposes.has(a.id)).map(({ slug, titre }) => ({ slug, titre })),
    enCorrection: ateliers.filter((a) => deposes.has(a.id)).map(({ slug, titre }) => ({ slug, titre })),
    jalon: jalon
      ? {
          slug: jalon.slug,
          titre: jalon.titre,
          avant: toutes.slice(0, iJalon).filter((l) => compteeDansLaFormation(l) && l.etat !== "terminee").length,
          verrouille: jalon.verrouillee,
        }
      : null,
    live:
      live && livesAllumes
        ? { id: live.id, titre: typographie(live.titre), debut: live.debut, fin: live.fin, direct: live.debut <= maintenant && live.fin >= maintenant }
        : null,
  };
}

// Section : filtre par tag de la page des lives

// Les tags portés par des lives que l'élève voit (par leur nom, unique), avec leur clé stable pour l'adresse
// (« ?tag=make-essentiel ») : le nom affiché peut changer, la clé non. Dans l'ordre de création, comme sur les lives.
export async function tagsDesLives(noms: string[]) {
  if (!noms.length) return [];
  return prisma.tag.findMany({ where: { nom: { in: noms } }, orderBy: { createdAt: "asc" }, select: { cle: true, nom: true, couleur: true } });
}

// Section : Lives sur l'accueil

// Au-delà, un prochain live n'est pas « proche » : il ne prend pas de place sur l'accueil d'un élève qui a une leçon à reprendre.
const LIVE_PROCHE_MS = 14 * 86_400_000;

export type LivesDeLAccueil = { direct: EvenementAffiche | null; prochain: EvenementAffiche | null; prochainProche: boolean };

// Le live en cours, et le prochain, parmi ceux que l'élève voit (lib/evenements.ts).
export async function livesDeLAccueil(utilisateur: UtilisateurCourant): Promise<LivesDeLAccueil> {
  const { aVenir } = await evenementsDuLecteur(utilisateur, { passes: false });
  const prochain = aVenir.find((e) => e.etat === "a_venir") ?? null;
  return {
    direct: aVenir.find((e) => e.etat === "direct") ?? null,
    prochain,
    prochainProche: prochain ? prochain.debut.getTime() - Date.now() < LIVE_PROCHE_MS : false,
  };
}
