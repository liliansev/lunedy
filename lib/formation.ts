import "server-only";
import { cache } from "react";
import type { Prisma, TypeLecon } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { sansBacsASable } from "@/lib/bac-a-sable/retrait";
import { prisma } from "@/lib/db";
import { estimerQuiz } from "@/lib/duree";
import { fonctionActive } from "@/lib/fonctions";
import { debutAccesFormation, fermeJusquau } from "@/lib/ouverture";
import { compteeDansLaFormation } from "@/lib/lecons-comptees";
import { appliquerOrdre, bloquanteAvant, leconAReprendre, type LeconBloquante } from "@/lib/ordre-lecons";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";

export type EtatLecon = "terminee" | "en_cours" | "a_venir";

export type LeconDuFil = {
  id: string;
  slug: string;
  titre: string;
  type: TypeLecon;
  dureeSecondes: number | null;
  etat: EtatLecon;
  brouillon: boolean;
  // La leçon se voit mais ne s'ouvre pas : module à ouverture différée pas encore ouvert pour cet élève, ou leçon
  // précédente à terminer d'abord (`bloqueePar`, lib/ordre-lecons.ts).
  verrouillee: boolean;
  bloqueePar: LeconBloquante | null;
  // Leçon d'un module optionnel (bonus) : hors du total de la formation, ne ferme pas la suite (lib/lecons-comptees.ts)
  optionnel: boolean;
  // Où l'élève s'est arrêté dans la vidéo (0 sans lecture), pour « Reprise à 12:34 »
  positionSecondes: number;
  // Leçon sans vidéo : durée estimée (texte à 200 mots par minute, quiz à une minute par question, atelier : la durée
  // écrite dans sa consigne), sinon null. Rien n'est inventé pour une check-list ou un atelier sans durée (A-26, E-18).
  dureeEstimee: number | null;
};

export type ModuleDuFil = {
  id: string;
  titre: string;
  lecons: LeconDuFil[];
  termine: boolean;
  fermeJusquau: Date | null;
  // Leçons dans l'ordre pour cet élève (réglage de la formation ; jamais pour l'admin)
  ordreImpose: boolean;
  // Module optionnel (bonus) : l'élève peut le passer, il s'annonce « Bonus » à la place de « Module N »
  optionnel: boolean;
  // Numéro affiché (« Module 3 ») : celui du titre importé (« Chapitre 7 », « Module 0 ») s'il en a un,
  // sinon le suivant du module précédent (un module optionnel ne compte pas dans la suite des numéros).
  // `numeroDansTitre` : le titre le porte déjà, ne pas le répéter.
  numero: number;
  numeroDansTitre: boolean;
  // Leçons faites et comptées (hors jalon), durée totale (vidéos et durées estimées) : calculées, jamais stockées.
  faites: number;
  comptees: number;
  dureeSecondes: number;
  // Date d'ouverture déjà écrite à l'heure de Paris (« 15 nov. », « jeudi 5 novembre ») : le navigateur l'affiche
  // telle quelle, sans écart de fuseau entre le serveur et l'élève.
  ouvreLeCourt: string | null;
  ouvreLeLong: string | null;
};

export type FormationDetail = {
  id: string;
  slug: string;
  titre: string;
  sousTitre: string | null;
  description: string | null;
  modules: ModuleDuFil[];
  totalLecons: number;
  terminees: number;
  // Prochaine leçon à suivre : la leçon en cours, sinon la première non terminée
  prochaine: { slug: string; titre: string } | null;
};

const PARIS = "Europe/Paris";
const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "numeric", month: "short" });
const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "long", day: "numeric", month: "long" });
export const dateCourte = (d: Date) => DATE_COURTE.format(d);
export const dateLongue = (d: Date) => DATE_LONGUE.format(d);

// Durée écrite à la main dans la consigne d'un atelier (« 45 min », « 1 h 30 », « 2 heures ») : lue en secondes pour le
// programme et l'affiche, qui disent la même chose. Un texte sans durée chiffrée (« une soirée ») ne donne rien.
export function dureeDuTexte(texte: string | null | undefined) {
  if (!texte) return null;
  const heures = texte.match(/(\d{1,2})\s*h(?:eures?)?\b\s*(?:(\d{1,2})\s*(?:min(?:utes?)?)?)?/i);
  if (heures) return (Number(heures[1]) * 60 + Number(heures[2] ?? 0)) * 60 || null;
  const minutes = texte.match(/(\d{1,3})\s*min(?:utes?)?\b/i);
  return minutes ? Number(minutes[1]) * 60 || null : null;
}

// « Chapitre 7 : Les APIs », « 🏗️ Module 1 - Fondations » : le numéro que porte déjà le titre.
const NUMERO_TITRE = /^[^\p{L}\p{N}]*(?:module|chapitre|partie|semaine|étape)\s*(\d{1,3})\b/iu;
export function numeroDuTitre(titre: string) {
  const m = titre.match(NUMERO_TITRE);
  return m ? Number(m[1]) : null;
}

// Numéro d'un module dans le programme, d'après celui qui le précède (`precedent`) : celui de son titre, sinon le suivant.
// Un module optionnel (bonus, placé où l'admin veut) ne fait pas avancer la suite : « Module 0 », « Bonus »,
// « Module 1 ». `suite` : le numéro à passer au module suivant.
export function numeroDuModule(m: { titre: string; optionnel: boolean }, rang: number, precedent: number) {
  const numero = numeroDuTitre(m.titre) ?? (rang === 0 ? 1 : precedent + 1);
  return { numero, suite: m.optionnel ? precedent : numero };
}

// Un élève voit une formation publiée s'il a un accès actif à l'un de ses tags ; l'admin voit tout, brouillons compris.
function filtreFormation(utilisateur: UtilisateurCourant): Prisma.FormationWhereInput {
  if (utilisateur.role === "ADMIN") return {};
  return { statut: "PUBLIEE", tags: { some: { acces: { some: { userId: utilisateur.id, ...accesActif() } } } } };
}

// Ce qui se lit d'une formation pour composer son programme : `formationDetail` (une) et `detailsDesFormations` (toutes
// celles d'une page, en une fois).
function selectionDetail(userId: string, admin: boolean) {
  return {
    id: true,
    slug: true,
    titre: true,
    sousTitre: true,
    description: true,
    ordreImpose: true,
    // Début de l'accès de l'élève à cette formation, pour l'ouverture différée des modules
    tags: { select: { acces: { where: { userId, retireLe: null }, select: { debut: true } } } },
    modules: {
      // Un module dont aucune leçon n'est publiée reste invisible pour l'élève.
      where: admin ? {} : { lecons: { some: { statut: "PUBLIEE" } } },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        titre: true,
        ouvertureJours: true,
        ouvertureLe: true,
        optionnel: true,
        // Ouvert pour cet élève par une automatisation (« ouvrir le module ») : ne se ferme plus pour lui
        ouvertures: { where: { userId }, select: { userId: true } },
        lecons: {
          where: admin ? {} : { statut: "PUBLIEE" },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            slug: true,
            titre: true,
            type: true,
            statut: true,
            dureeSecondes: true,
            progressions: { where: { userId }, select: { statut: true, positionSecondes: true } },
          },
        },
      },
    },
  } satisfies Prisma.FormationSelect;
}

type FormationLue = Prisma.FormationGetPayload<{ select: ReturnType<typeof selectionDetail> }>;

// Durée estimée des leçons sans vidéo, lue par la base : mots d'un texte, questions d'un quiz, durée écrite dans la
// consigne d'un atelier. Le texte des leçons ne remonte pas jusqu'ici. Les autres types (check-list, vidéo pas encore
// prête) n'ont pas de durée : on n'en invente pas.
async function dureesEstimees(formations: FormationLue[]): Promise<ReadonlyMap<string, number | null>> {
  const ids = formations
    .flatMap((f) => f.modules)
    .flatMap((m) => m.lecons.filter((l) => !l.dureeSecondes && ["TEXTE", "QUIZ", "ATELIER"].includes(l.type)).map((l) => l.id));
  const mesures = ids.length
    ? await prisma.$queryRaw<{ id: string; mots: number; questions: number | null; atelier: string | null }[]>`
        SELECT id,
          CASE WHEN type = 'TEXTE' THEN coalesce(array_length(regexp_split_to_array(nullif(btrim("contenuMd"), ''), '[[:space:]]+'), 1), 0) ELSE 0 END::int AS mots,
          CASE WHEN type = 'QUIZ' AND jsonb_typeof(donnees->'questions') = 'array' THEN jsonb_array_length(donnees->'questions') END::int AS questions,
          CASE WHEN type = 'ATELIER' THEN donnees->>'duree' END AS atelier
        FROM "Lecon" WHERE id = ANY(${ids})`
    : [];
  return new Map(
    mesures.map(
      (x) =>
        [
          x.id,
          x.questions ? estimerQuiz(x.questions) : x.atelier !== null ? dureeDuTexte(x.atelier) : x.mots ? Math.max(1, Math.ceil(x.mots / 200)) * 60 : null,
        ] as const,
    ),
  );
}

// Les titres saisis ou importés sortent d'ici à la française (espaces insécables, apostrophe courbe) : l'accueil, la page
// de la formation, le programme et la leçon disent le même titre, sans le corriger chacun (REGRESSION-eleve-2).
function composer(formation: FormationLue, estimees: ReadonlyMap<string, number | null>, admin: boolean): FormationDetail {
  const debutAcces = debutAccesFormation(formation.tags);
  const maintenant = new Date();
  let numeroPrecedent = 0;
  const modulesBruts: ModuleDuFil[] = formation.modules.map((m, i) => {
    // L'administration voit tout ouvert ; le réglage s'affiche dans le constructeur.
    const ferme = admin
      ? null
      : fermeJusquau(m, debutAcces, { maintenant, dejaCommence: m.ouvertures.length > 0 || m.lecons.some((l) => l.progressions.length > 0) });
    const lecons = m.lecons.map<LeconDuFil>((l) => ({
      id: l.id,
      slug: l.slug,
      titre: typographie(l.titre),
      type: l.type,
      dureeSecondes: l.dureeSecondes,
      brouillon: l.statut === "BROUILLON",
      verrouillee: ferme !== null,
      bloqueePar: null,
      optionnel: m.optionnel,
      etat: l.progressions[0]?.statut === "TERMINEE" ? "terminee" : l.progressions[0] ? "en_cours" : "a_venir",
      positionSecondes: l.progressions[0]?.positionSecondes ?? 0,
      dureeEstimee: l.dureeSecondes || l.type === "JALON" ? null : (estimees.get(l.id) ?? null),
    }));
    const comptees = lecons.filter((l) => l.type !== "JALON");
    const faites = comptees.filter((l) => l.etat === "terminee").length;
    const { numero, suite } = numeroDuModule(m, i, numeroPrecedent);
    numeroPrecedent = suite;
    const duTitre = numeroDuTitre(m.titre);
    return {
      id: m.id,
      titre: typographie(m.titre),
      lecons,
      termine: comptees.length > 0 && faites === comptees.length,
      fermeJusquau: ferme,
      ordreImpose: !admin && formation.ordreImpose,
      optionnel: m.optionnel,
      numero,
      numeroDansTitre: duTitre !== null,
      faites,
      comptees: comptees.length,
      dureeSecondes: lecons.reduce((total, l) => total + (l.dureeSecondes ?? l.dureeEstimee ?? 0), 0),
      ouvreLeCourt: ferme ? dateCourte(ferme) : null,
      ouvreLeLong: ferme ? dateLongue(ferme) : null,
    };
  });

  const modules = appliquerOrdre(modulesBruts);
  const toutes = modules.flatMap((m) => m.lecons);
  const comptees = toutes.filter(compteeDansLaFormation);
  const suivante = leconAReprendre(toutes);

  return {
    id: formation.id,
    slug: formation.slug,
    titre: typographie(formation.titre),
    sousTitre: formation.sousTitre ? typographie(formation.sousTitre) : null,
    description: formation.description ? typographie(formation.description) : null,
    modules,
    totalLecons: comptees.length,
    terminees: comptees.filter((l) => l.etat === "terminee").length,
    prochaine: suivante ? { slug: suivante.slug, titre: suivante.titre } : null,
  };
}

export const formationDetail = cache(async (utilisateur: UtilisateurCourant, slug: string): Promise<FormationDetail | null> => {
  const admin = utilisateur.role === "ADMIN";
  const formation = await prisma.formation.findFirst({
    where: { slug, ...filtreFormation(utilisateur) },
    select: selectionDetail(utilisateur.id, admin),
  });
  return formation ? composer(formation, await dureesEstimees([formation]), admin) : null;
});

// Plusieurs formations d'un coup, par slug, avec les mêmes règles : l'accueil et la page Ressources les veulent toutes,
// et les lire une par une refaisait chaque fois la dizaine de requêtes de `formationDetail`. Une formation que l'élève
// ne voit pas, ou qui échoue à se composer, manque simplement à l'appel (journalisée dans le second cas).
// Mis en cache pour la requête d'après la liste des slugs : deux lectures de la même liste n'en font qu'une.
const lireDetails = cache(async (utilisateur: UtilisateurCourant, liste: string): Promise<ReadonlyMap<string, FormationDetail>> => {
  const admin = utilisateur.role === "ADMIN";
  const formations = await prisma.formation.findMany({
    where: { slug: { in: liste.split("\n") }, ...filtreFormation(utilisateur) },
    select: selectionDetail(utilisateur.id, admin),
  });
  const estimees = await dureesEstimees(formations);
  const details = new Map<string, FormationDetail>();
  for (const formation of formations) {
    try {
      details.set(formation.slug, composer(formation, estimees, admin));
    } catch (erreur) {
      console.error("[formation] programme non composé", formation.slug, erreur);
    }
  }
  return details;
});

export async function detailsDesFormations(utilisateur: UtilisateurCourant, slugs: string[]): Promise<ReadonlyMap<string, FormationDetail>> {
  return slugs.length ? lireDetails(utilisateur, [...new Set(slugs)].sort().join("\n")) : new Map();
}

export async function leconDetail(utilisateur: UtilisateurCourant, slugFormation: string, slugLecon: string) {
  const formation = await formationDetail(utilisateur, slugFormation);
  if (!formation) return null;

  const fil = formation.modules.flatMap((m) =>
    m.lecons.map((l) => ({
      ...l,
      module: m.titre,
      moduleId: m.id,
      numeroModule: m.numero,
      fermeJusquau: m.fermeJusquau,
      // Place dans le module (« Leçon 4 sur 7 »), jalon non compté
      rang: l.type === "JALON" ? null : m.lecons.filter((x) => x.type !== "JALON").findIndex((x) => x.id === l.id) + 1,
      totalModule: m.comptees,
    })),
  );
  const index = fil.findIndex((l) => l.slug === slugLecon);
  if (index === -1) return null;
  const voisines = { precedente: index > 0 ? fil[index - 1] : null, suivante: index < fil.length - 1 ? fil[index + 1] : null };
  const place = { numeroModule: fil[index].numeroModule, rang: fil[index].rang, totalModule: fil[index].totalModule, moduleId: fil[index].moduleId };

  // Module pas encore ouvert : rien du contenu n'est lu, la page montre seulement la date d'ouverture.
  if (fil[index].verrouillee) {
    const l = fil[index];
    return {
      formation,
      lecon: {
        id: l.id,
        slug: l.slug,
        titre: l.titre,
        type: l.type,
        contenuMd: null,
        videoCle: null,
        vimeoId: null,
        donnees: null,
        dureeSecondes: l.dureeSecondes,
        module: l.module,
        fermeJusquau: l.fermeJusquau,
        bloqueePar: l.bloqueePar,
        terminee: false,
        positionSecondes: 0,
        ...place,
      },
      ...voisines,
    };
  }

  const lecon = await prisma.lecon.findUnique({
    where: { id: fil[index].id },
    select: {
      id: true,
      slug: true,
      titre: true,
      type: true,
      contenuMd: true,
      videoCle: true,
      vimeoId: true,
      donnees: true,
      dureeSecondes: true,
      progressions: { where: { userId: utilisateur.id }, select: { statut: true, positionSecondes: true } },
    },
  });
  if (!lecon) return null;

  return {
    formation,
    lecon: {
      ...lecon,
      contenuMd: lecon.contenuMd && !(await fonctionActive("bacASable")) ? sansBacsASable(lecon.contenuMd) : lecon.contenuMd,
      module: fil[index].module,
      // Module pas encore ouvert : la page montre la date d'ouverture à la place du contenu.
      fermeJusquau: fil[index].fermeJusquau,
      bloqueePar: null,
      terminee: lecon.progressions[0]?.statut === "TERMINEE",
      positionSecondes: lecon.progressions[0]?.positionSecondes ?? 0,
      ...place,
    },
    ...voisines,
  };
}

// Formation publiée à laquelle l'élève a eu accès mais n'a plus accès (fin d'abonnement, accès retiré) : un ancien
// favori vers une de ses leçons mène alors à la page de la formation, qui annonce « Votre accès a pris fin », pas à
// « Page introuvable » (E-51, A-22). Même règle que formationAccesTermine (lib/catalogue.ts), en plus léger.
export async function accesTermine(utilisateur: UtilisateurCourant, slug: string) {
  if (utilisateur.role === "ADMIN") return false;
  const formation = await prisma.formation.findFirst({
    where: { slug, statut: "PUBLIEE", tags: { some: { acces: { some: { userId: utilisateur.id } } } } },
    select: { tags: { select: { acces: { where: { userId: utilisateur.id }, select: { fin: true, retireLe: true } } } } },
  });
  if (!formation) return false;
  const maintenant = new Date();
  // Encore un accès actif : la leçon est seulement introuvable autrement (leçon retirée, adresse fausse).
  return !formation.tags.flatMap((t) => t.acces).some((a) => !a.retireLe && (!a.fin || a.fin > maintenant));
}

// Ce qu'un utilisateur peut faire d'une leçon : null s'il n'y a pas accès (brouillon, formation fermée) ;
// `fermeJusquau` renseigné si son module n'est pas encore ouvert pour lui, `bloqueePar` si une leçon précédente reste à
// terminer (leçons dans l'ordre, lib/ordre-lecons.ts).
export async function etatLecon(utilisateur: { id: string; role: "ADMIN" | "ELEVE" }, leconId: string) {
  const lecon = await prisma.lecon.findUnique({
    where: { id: leconId },
    select: {
      id: true,
      type: true,
      statut: true,
      videoCle: true,
      vimeoId: true,
      moduleId: true,
      module: {
        select: { formationId: true, ouvertureJours: true, ouvertureLe: true, ouvertures: { where: { userId: utilisateur.id }, select: { userId: true } } },
      },
    },
  });
  if (!lecon) return null;
  if (utilisateur.role === "ADMIN") return { lecon, fermeJusquau: null, bloqueePar: null };
  if (lecon.statut !== "PUBLIEE") return null;
  const formation = await prisma.formation.findFirst({
    where: { id: lecon.module.formationId, ...filtreFormation({ id: utilisateur.id, role: "ELEVE", nom: "", email: "" }) },
    select: { ordreImpose: true, tags: { select: { acces: { where: { userId: utilisateur.id, retireLe: null }, select: { debut: true } } } } },
  });
  if (!formation) return null;
  const bloqueePar = formation.ordreImpose ? await bloquanteDe(utilisateur.id, lecon.module.formationId, lecon.id) : null;
  const ferme = fermeJusquau(lecon.module, debutAccesFormation(formation.tags));
  // Déjà commencé, ou ouvert pour lui par une automatisation : le module reste ouvert pour cet élève (voir fermeJusquau).
  // Comme le programme, seules les leçons publiées comptent (une progression sur un brouillon dépublié ne rouvre rien,
  // R-ELE-7).
  const dejaCommence = ferme
    ? lecon.module.ouvertures.length > 0 ||
      (await prisma.progression.count({ where: { userId: utilisateur.id, lecon: { moduleId: lecon.moduleId, statut: "PUBLIEE" } } })) > 0
    : false;
  return { lecon, fermeJusquau: dejaCommence ? null : ferme, bloqueePar };
}

// Leçons publiées de la formation dans l'ordre du programme (modules puis leçons, comme formationDetail), avec l'état
// de l'élève : la première à terminer avant `leconId`, ou null.
async function bloquanteDe(userId: string, formationId: string, leconId: string) {
  const lecons = await prisma.lecon.findMany({
    where: { statut: "PUBLIEE", module: { formationId } },
    orderBy: [{ module: { position: "asc" } }, { module: { createdAt: "asc" } }, { position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      slug: true,
      titre: true,
      type: true,
      module: { select: { optionnel: true } },
      progressions: { where: { userId }, select: { statut: true } },
    },
  });
  return bloquanteAvant(
    lecons.map((l) => ({
      id: l.id,
      slug: l.slug,
      titre: typographie(l.titre),
      type: l.type,
      optionnel: l.module.optionnel,
      statut: l.progressions[0]?.statut ?? null,
    })),
    leconId,
  );
}

// Vérifie qu'un utilisateur peut suivre une leçon (pour les actions, la vidéo et les fichiers) : module fermé et leçon
// précédente à terminer compris.
export async function peutSuivreLecon(utilisateur: { id: string; role: "ADMIN" | "ELEVE" }, leconId: string) {
  const etat = await etatLecon(utilisateur, leconId);
  return etat && !etat.fermeJusquau && !etat.bloqueePar ? etat.lecon : null;
}

export { formaterDuree } from "@/lib/duree";
