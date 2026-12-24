import "server-only";
import { objetAvecPrenom } from "@/emails/automatisation";
import { Prisma } from "@/generated/prisma/client";
import { DOMAINE_APERCU } from "@/lib/apercu";
import { accesActif, ouvrirAccesParAutomatisation, referenceExecution, retirerAccesParAutomatisation } from "@/lib/acces";
import {
  appelerWebhookAutomatisation,
  envoyerAlertesEnAttente,
  envoyerEmailAutomatisation,
  ErreurDefinitive,
  mettreEnFileAlerte,
  prochainMinuitUtc,
  ReportQuota,
} from "@/lib/actions-automatisations";
import { prisma } from "@/lib/db";
import { ecrirePoses, ecrireRetraits } from "@/lib/etiquettes";
import { leconsComptees } from "@/lib/lecons-comptees";
import {
  automatisationConcernee,
  cleAchat,
  COLONNES_SOURCE,
  type EvenementACreer,
  enregistrerEvenements,
  type SuiteEvenements,
} from "@/lib/evenements-automatisations";
import { FINE, guillemets } from "@/lib/typographie";
import {
  type BilanAutomatisations,
  type Branche,
  bilanVide,
  CIBLES_DE_L_ACTION,
  citer,
  cumulerBilans,
  type DeclencheurVue,
  dureeAttente,
  type EtapeVue,
  type GenreSource,
  LIBELLE_DECLENCHEUR,
  lireConfig,
  phraseCondition,
  problemesEtape,
  resumeEtape,
  SOURCE_DU_DECLENCHEUR,
} from "@/lib/validations/automatisations";
import { organismeCourant } from "@/lib/organisme/contexte";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

export type { BilanAutomatisations };

// Automatisations : des workflows à la manière de Circle. Dans les textes : « tag » = étiquette (modèle Etiquette), «
// groupe d'accès » = modèle Tag. Un workflow (modèle Automatisation) a un déclencheur et sa source, une audience (tous,
// ou les membres qui ont au moins un des tags ou groupes choisis ; jamais ceux qui portent un tag exclu), et des étapes
// en arbre (EtapeAutomatisation) : actions à la suite (donner ou retirer des groupes, ajouter ou retirer des tags,
// e-mail au membre, alerte à l'adresse de contact, appel d'une URL), attentes (N heures ou N jours) et conditions « si
// / sinon » (deux branches). Durables : chaque déclenchement est d'abord un événement de la file générique
// (EvenementAutomatisation, lib/evenements-automatisations.ts) écrit dans la même transaction que sa cause. Traiter
// l'événement crée, pour chaque workflow actif dont la source correspond et dont le membre est dans l'audience, une
// exécution (ExecutionAutomatisation, une par événement et par workflow), puis la fait avancer aussitôt (l'écran et
// l'API rendent le bilan). Une exécution avance d'étape en étape et s'arrête à une attente (reprise par le tour d'une
// minute, après un redémarrage aussi), une fin, un échec ou un arrêt ; une étape réussie n'est jamais rejouée. Une
// étape en échec temporaire (Resend indisponible, URL sans réponse, 429 ou 5xx, base) réessaie après 5 min, 30 min, 2 h
// puis 12 h, 5 essais au plus et jamais au-delà de 24 h après son premier essai ; une erreur définitive
// (ErreurDefinitive) fait échouer l'exécution au premier essai ; un e-mail retenu par le quota du jour attend minuit
// UTC sans compter d'essai. Les workflows s'enchaînent (une étape pose un tag qui lance un autre workflow) sur
// PROFONDEUR_MAX niveaux, chacun au plus une fois par élève et par chaîne : au-delà, ou déjà lancé, l'exécution est
// arrêtée et l'arrêt est noté. Chaque action laisse une activité « automatisation.appliquee » sur la fiche élève ; une
// attente, « automatisation.attente » ; une condition, « automatisation.condition » ; un échec, « automatisation.echec
// » (nouvel essai prévu, ou abandon) ; un arrêt, « automatisation.arretee ». Le moteur ne lève jamais : un webhook ou
// une action de l'admin ne doit pas échouer à cause d'une automatisation. Une chaîne `silencieuse` (opération en masse,
// don manuel, API sans e-mail) n'envoie aucun e-mail au membre ; les autres comptent dans le quota des e-mails
// facultatifs du jour (lib/quota-email.ts). Les comptes d'aperçu ne déclenchent rien.

export const PROFONDEUR_MAX = 3;
export const ESSAIS_MAX = 5;
const ESPACEMENT_ESSAIS_MS = [5 * 60_000, 30 * 60_000, 2 * 3_600_000, 12 * 3_600_000];
const DUREE_MAX_ESSAIS_MS = 24 * 3_600_000;
// Un traitement en cours garde son événement ou son exécution ; au-delà de 10 min, il est considéré perdu et le tour le reprend.
const VERROU_PERDU_MS = 10 * 60_000;
// Une exécution créée par le traitement immédiat d'un événement : le tour ne la reprend qu'après ce délai de grâce.
const GRACE_EXECUTION_MS = 2 * 60_000;
// Garde-fou d'une seule avancée (les étapes sont 50 au plus par workflow)
const ETAPES_PAR_AVANCEE = 60;
// Journal d'une exécution : les dernières entrées seulement
const JOURNAL_MAX = 100;

// Contexte d'une chaîne : niveau, workflows déjà lancés (« <workflow>:<élève> », partagé par tous les maillons), ce qui
// l'a lancée, et sans e-mail aux élèves.
export type ChaineAutomatisation = { profondeur: number; deja: Set<string>; origine: string | null; silencieux: boolean };

export const CHAMPS_SOURCE = {
  etiquetteSource: { select: { id: true, nom: true, couleur: true, archiveLe: true } },
  offreSource: { select: { id: true, nom: true, archiveeLe: true } },
  groupeSource: { select: { id: true, nom: true, cle: true, couleur: true, archiveLe: true } },
  formationSource: { select: { id: true, titre: true } },
  moduleSource: { select: { id: true, titre: true, formation: { select: { id: true, titre: true } } } },
  leconSource: { select: { id: true, titre: true, module: { select: { formation: { select: { titre: true } } } } } },
  liveSource: { select: { id: true, titre: true } },
} satisfies Prisma.AutomatisationSelect;

const REFERENCE = { orderBy: { createdAt: "asc" }, select: { id: true, nom: true, couleur: true, archiveLe: true } } as const;

export const CHAMPS_ETAPE = {
  id: true,
  type: true,
  parentId: true,
  branche: true,
  ordre: true,
  action: true,
  condition: true,
  config: true,
  groupes: { orderBy: { createdAt: "asc" }, select: { id: true, nom: true, cle: true, couleur: true, archiveLe: true } },
  etiquettes: REFERENCE,
  formation: { select: { id: true, titre: true } },
  offre: { select: { id: true, nom: true, archiveeLe: true } },
  lecon: { select: { id: true, titre: true, type: true, module: { select: { formation: { select: { titre: true } } } } } },
  module: { select: { id: true, titre: true, ouvertureJours: true, ouvertureLe: true, formation: { select: { titre: true } } } },
  live: { select: { id: true, titre: true, debut: true } },
  automatisationsCibles: { orderBy: { createdAt: "asc" }, select: { id: true, nom: true } },
  webhookSecret: true,
  webhookDernierCode: true,
  webhookDerniereDureeMs: true,
  webhookDernierAppelLe: true,
  webhookDerniereErreur: true,
  webhookEssaiCode: true,
  webhookEssaiDureeMs: true,
  webhookEssaiLe: true,
  webhookEssaiErreur: true,
} satisfies Prisma.EtapeAutomatisationSelect;

export const CHAMPS_WORKFLOW = {
  ...COLONNES_SOURCE,
  nom: true,
  delaiJours: true,
  delaiHeures: true,
  active: true,
  actifDepuis: true,
  ...CHAMPS_SOURCE,
  audienceRestreinte: true,
  audienceEtiquettes: REFERENCE,
  audienceGroupes: REFERENCE,
  exclusionEtiquettes: REFERENCE,
  etapes: { orderBy: [{ ordre: "asc" }, { createdAt: "asc" }], select: CHAMPS_ETAPE },
} satisfies Prisma.AutomatisationSelect;
export type WorkflowLu = Prisma.AutomatisationGetPayload<{ select: typeof CHAMPS_WORKFLOW }>;
export type EtapeLue = WorkflowLu["etapes"][number];
type SourceLue = Pick<
  WorkflowLu,
  "declencheur" | "etiquetteSource" | "offreSource" | "groupeSource" | "formationSource" | "moduleSource" | "leconSource" | "liveSource" | "delaiJours"
>;

// Source facultative laissée vide : la phrase qui la remplace (« toutes les leçons »)
const SANS_SOURCE: Partial<Record<NonNullable<WorkflowLu["declencheur"]>, string>> = {
  ACCES_EXPIRE_BIENTOT: "tous les groupes",
  LIVRABLE_DEPOSE: "toutes les leçons",
  LIVRABLE_CORRIGE: "toutes les leçons",
  PAIEMENT_ECHOUE: "tous les paiements",
  LIVE_PRESENT: "tous les lives",
  LIVE_ABSENT: "tous les lives",
  QUESTION_POSEE: "toutes les formations",
  QUESTION_SANS_REPONSE: "toutes les formations",
  QUIZ_ECHOUE: "tous les quiz",
};

// La source choisie, avec son genre (null : aucune)
export const sourceDe = (a: SourceLue): { id: string; nom: string; genre: GenreSource } | null => {
  if (a.etiquetteSource) return { id: a.etiquetteSource.id, nom: a.etiquetteSource.nom, genre: "etiquette" };
  if (a.offreSource) return { id: a.offreSource.id, nom: a.offreSource.nom, genre: "offre" };
  if (a.groupeSource) return { id: a.groupeSource.id, nom: a.groupeSource.nom, genre: "groupe" };
  if (a.moduleSource) return { id: a.moduleSource.id, nom: `${a.moduleSource.titre} (${a.moduleSource.formation.titre})`, genre: "module" };
  if (a.leconSource) return { id: a.leconSource.id, nom: `${a.leconSource.titre} (${a.leconSource.module.formation.titre})`, genre: "lecon" };
  if (a.liveSource) return { id: a.liveSource.id, nom: a.liveSource.titre, genre: "live" };
  if (a.formationSource) return { id: a.formationSource.id, nom: a.formationSource.titre, genre: "formation" };
  return null;
};

// Nom de la source, pour les phrases et le journal : tag, offre, groupe, formation, « module » de formation, leçon, live,
// le délai d'inactivité (sans source), ou ce que vaut une source facultative laissée vide
export function nomSource(a: SourceLue) {
  if (a.declencheur === "INACTIF") return `${a.delaiJours ?? "?"} jours`;
  const s = sourceDe(a);
  if (s) return s.nom;
  return (a.declencheur && SANS_SOURCE[a.declencheur]) ?? "source supprimée";
}

// Ce que voit l'admin ou l'élève d'un workflow sans nom : « Tag ajouté « Bootcamp » », « Offre achetée « Gestion de projet » ».
export function libelleAutomatisation(a: { nom: string | null; declencheur: keyof typeof LIBELLE_DECLENCHEUR | null }, source: string) {
  if (a.nom) return a.nom;
  return a.declencheur ? `${LIBELLE_DECLENCHEUR[a.declencheur]} ${guillemets(source)}` : "Brouillon sans déclencheur";
}

export function vueEtape(e: EtapeLue): EtapeVue {
  return {
    id: e.id,
    type: e.type,
    parentId: e.parentId,
    branche: e.branche,
    ordre: e.ordre,
    action: e.action,
    condition: e.condition,
    config: lireConfig(e.config),
    groupes: e.groupes.map((g) => ({ id: g.id, nom: g.nom })),
    etiquettes: e.etiquettes.map((t) => ({ id: t.id, nom: t.nom })),
    formation: e.formation ? { id: e.formation.id, nom: e.formation.titre } : null,
    offre: e.offre ? { id: e.offre.id, nom: e.offre.nom } : null,
    lecon: e.lecon ? { id: e.lecon.id, nom: e.lecon.titre } : null,
    module: e.module ? { id: e.module.id, nom: e.module.titre } : null,
    live: e.live ? { id: e.live.id, nom: e.live.titre } : null,
    automatisations: e.automatisationsCibles.map((a) => ({ id: a.id, nom: a.nom ?? "Automatisation sans nom" })),
    webhookSecretDefini: Boolean(e.webhookSecret),
  };
}

// L'objectif d'un workflow (étape OBJECTIF, hors de l'arbre), ou null
export const objectifDe = <T extends { type: string }>(etapes: T[]) => etapes.find((e) => e.type === "OBJECTIF") ?? null;

export function vueDeclencheur(w: WorkflowLu): DeclencheurVue {
  return {
    declencheur: w.declencheur,
    source: sourceDe(w),
    delaiJours: w.delaiJours,
    delaiHeures: w.delaiHeures,
    seuil: w.seuil,
    audienceRestreinte: w.audienceRestreinte,
    audienceEtiquettes: w.audienceEtiquettes.map((t) => ({ id: t.id, nom: t.nom })),
    audienceGroupes: w.audienceGroupes.map((g) => ({ id: g.id, nom: g.nom })),
    exclusionEtiquettes: w.exclusionEtiquettes.map((t) => ({ id: t.id, nom: t.nom })),
  };
}

// ---------- Arbre des étapes ----------

// La suite (parent, branche), dans l'ordre ; l'objectif (hors de l'arbre) n'en fait jamais partie
export function suiteDe<T extends { type: string; parentId: string | null; branche: Branche | null; ordre: number }>(
  etapes: T[],
  parentId: string | null,
  branche: Branche | null,
) {
  return etapes.filter((e) => e.type !== "OBJECTIF" && e.parentId === parentId && e.branche === branche).toSorted((a, b) => a.ordre - b.ordre);
}
const etapeSuivante = (etapes: EtapeLue[], e: EtapeLue) => {
  const suite = suiteDe(etapes, e.parentId, e.branche);
  return suite[suite.findIndex((x) => x.id === e.id) + 1] ?? null;
};

const messageCourt = (erreur: unknown) => (erreur instanceof Error ? erreur.message : String(erreur)).replace(/\s+/g, " ").slice(0, 300);

// Une écriture d'activité refusée reste au journal du serveur, sans interrompre la chaîne ; rend faux (trace perdue).
async function journaliser(userId: string, type: string, details: Prisma.InputJsonObject) {
  return prisma.activite.create({ data: { userId, type, details } }).then(
    () => true,
    (e: unknown) => {
      console.error("[automatisations] activité non notée", type, userId, e);
      return false;
    },
  );
}

type EvenementLu = Prisma.EvenementAutomatisationGetPayload<object>;

// ---------- Traitement d'un événement : une exécution par workflow ----------

// Prend l'événement (verrou, un essai de plus) s'il est encore en attente et libre ; null s'il est traité ou déjà pris.
// Sans regarder `prochainEssaiLe` : c'est le traitement immédiat, juste après l'écriture (le tour, lui, ne prend que les
// événements dus).
async function prendre(id: string): Promise<EvenementLu | null> {
  const [ev] = await prisma.evenementAutomatisation.updateManyAndReturn({
    where: { id, traiteLe: null, OR: [{ verrouLe: null }, { verrouLe: { lt: new Date(Date.now() - VERROU_PERDU_MS) } }] },
    data: { verrouLe: new Date(), essais: { increment: 1 } },
  });
  return ev ?? null;
}

// Crée les exécutions de l'événement (une par workflow actif dont la source correspond, créé avant lui, et dont le membre
// est dans l'audience), le marque traité, puis fait avancer chaque exécution aussitôt, dans la même chaîne. Si la
// création échoue (base), l'événement est réessayé (calendrier plus haut) ; un workflow déjà servi n'est pas recréé
// (`faites`). Ne lève jamais : rend le bilan de l'événement, de ses exécutions et de leurs suites. `parent` : maillon
// d'une chaîne en cours.
export async function traiterEvenement(id: string, parent?: ChaineAutomatisation): Promise<BilanAutomatisations> {
  const bilan = bilanVide();
  let ev: EvenementLu | null;
  try {
    ev = await prendre(id);
  } catch (erreur) {
    // Base injoignable : rien n'est pris, le tour le reprendra.
    console.error("[automatisations] événement non pris", id, erreur);
    bilan.echecs += 1;
    return bilan;
  }
  if (!ev) return bilan;
  const chaine: ChaineAutomatisation = parent
    ? { ...parent, profondeur: ev.profondeur }
    : { profondeur: ev.profondeur, deja: new Set(), origine: ev.origine, silencieux: ev.silencieux };
  const espacement = ESPACEMENT_ESSAIS_MS[ev.essais - 1] ?? ESPACEMENT_ESSAIS_MS.at(-1)!;
  const dernier = ev.essais >= ESSAIS_MAX || Date.now() + espacement > ev.createdAt.getTime() + DUREE_MAX_ESSAIS_MS;

  let executions: string[] = [];
  let erreurEvenement: string | null = null;
  try {
    executions = await creerExecutions(ev, chaine, bilan);
  } catch (erreur) {
    // Échec avant même les workflows (lecture de l'élève ou des workflows, écriture d'une exécution) : temporaire.
    bilan.echecs += 1;
    erreurEvenement = messageCourt(erreur);
    console.error(`[automatisations] événement ${id} en échec`, erreur);
    if (!(await journaliserEchecEvenement(ev, erreur, dernier))) bilan.tracesPerdues += 1;
    if (dernier && ev.type === "OFFRE_ACHETEE") {
      await alerterAbandonAchat(ev, erreurEvenement).catch((e: unknown) => console.error("[automatisations] alerte d'abandon d'achat non envoyée", id, e));
    }
  }

  const reessayer = erreurEvenement !== null && !dernier;
  try {
    await prisma.evenementAutomatisation.update({
      where: { id },
      data: reessayer
        ? { verrouLe: null, derniereErreur: erreurEvenement, prochainEssaiLe: new Date(Date.now() + espacement) }
        : { traiteLe: new Date(), verrouLe: null, derniereErreur: erreurEvenement },
    });
  } catch (erreur) {
    // Marque non posée : le verrou expirera et le tour le reprendra, sans recréer ce qui est déjà fait (`faites`).
    console.error(`[automatisations] événement ${id} non marqué`, erreur);
  }

  // Les exécutions avancent ensuite, chacune pour soi (durables elles aussi : le tour reprend une exécution interrompue).
  for (const executionId of executions) cumulerBilans(bilan, await avancerExecution(executionId, chaine));
  return bilan;
}

async function alerterAbandonAchat(
  ev: { id: string; cle: string | null; userId: string; sourceId: string | null; origine: string | null },
  erreur: string | null,
) {
  const [{ alerterAdmin, adresseDuSite }, { emailAlerteAdmin }] = await Promise.all([import("@/lib/offres"), import("@/emails/alerte-admin")]);
  const eleve = await prisma.user.findUnique({ where: { id: ev.userId }, select: { name: true, email: true } });
  const offre = ev.sourceId ? await prisma.offre.findUnique({ where: { id: ev.sourceId }, select: { nom: true } }) : null;
  await alerterAdmin(
    `auto-achat-abandon:${ev.cle ?? ev.id}`,
    emailAlerteAdmin({
      sujet: "une automatisation d’achat a abandonné",
      resume: `Les accès de l’achat sont ouverts, mais une automatisation de l’achat ${offre ? `de ${offre.nom} ` : ""}a abandonné après ses essais.`,
      faits: [
        ["Offre", offre?.nom],
        ["Élève", eleve ? `${eleve.name} (${eleve.email})` : ev.userId],
        ["Dernière erreur", erreur],
        ["Achat", ev.origine],
      ],
      aFaire: "ouvrez la fiche de l’élève (le fil d’activité dit pourquoi), corrigez l’automatisation, puis posez à la main ce qu’elle devait poser.",
      lien: { libelle: "Ouvrir la fiche de l’élève", url: adresseDuSite(`/admin/eleves/${ev.userId}`) },
    }),
  );
}

// Traite les événements un à un. `avant` : instant au-delà duquel plus aucun n'est commencé (budget d'un tour) ; ceux qui
// restent attendent le tour suivant.
export async function traiterEvenements(ids: string[], parent?: ChaineAutomatisation, { avant }: { avant?: number } = {}) {
  const bilan = bilanVide();
  for (const id of ids) {
    if (avant !== undefined && Date.now() > avant) break;
    cumulerBilans(bilan, await traiterEvenement(id, parent));
  }
  return bilan;
}

// Achat : l'événement de la session Stripe (clé `achat:<session>`, écrit avec les accès par lib/acces.ts), tant qu'il
// n'est pas traité, même quand le paiement est rejoué (« deja »). Un événement déjà essayé n'est repris qu'à son heure
// (`prochainEssaiLe`) : un rejeu de Stripe ne consomme pas d'essai. Rend un bilan vide s'il n'y a rien.
export async function traiterAchat(session: string) {
  const ev = await prisma.evenementAutomatisation
    .findUnique({ where: { cle: cleAchat(session) }, select: { id: true, traiteLe: true, essais: true, prochainEssaiLe: true } })
    .catch((erreur: unknown) => {
      console.error("[automatisations] événement d'achat illisible", session, erreur);
      return undefined;
    });
  if (ev === undefined) return { ...bilanVide(), echecs: 1 };
  if (!ev || ev.traiteLe || (ev.essais > 0 && ev.prochainEssaiLe > new Date())) return bilanVide();
  return traiterEvenement(ev.id);
}

async function nomDeLaSource(ev: Pick<EvenementLu, "type" | "sourceId" | "donnees">): Promise<string> {
  const id = ev.sourceId ?? "";
  // Les déclencheurs de l'extension du 2026-11-02 écrivent le nom de ce qui les cause (leçon, live, offre…)
  const libelle = ev.donnees && typeof ev.donnees === "object" && !Array.isArray(ev.donnees) ? ev.donnees.libelle : undefined;
  if (typeof libelle === "string" && libelle) return libelle;
  switch (ev.type) {
    case "TAG_AJOUTE":
    case "TAG_RETIRE":
      return (await prisma.etiquette.findUnique({ where: { id }, select: { nom: true } }))?.nom ?? "source supprimée";
    case "OFFRE_ACHETEE":
      return (await prisma.offre.findUnique({ where: { id }, select: { nom: true } }))?.nom ?? "source supprimée";
    case "ACCES_DONNE":
    case "ACCES_TERMINE":
      return (await prisma.tag.findUnique({ where: { id }, select: { nom: true } }))?.nom ?? "source supprimée";
    case "FORMATION_TERMINEE":
      return (await prisma.formation.findUnique({ where: { id }, select: { titre: true } }))?.titre ?? "source supprimée";
    case "MODULE_TERMINE": {
      const m = await prisma.module.findUnique({ where: { id }, select: { titre: true, formation: { select: { titre: true } } } });
      return m ? `${m.titre} (${m.formation.titre})` : "source supprimée";
    }
    case "DELAI_APRES_ACCES":
    case "INACTIF":
    case "ACCES_EXPIRE_BIENTOT":
    case "QUESTION_SANS_REPONSE": {
      const a = await prisma.automatisation.findUnique({ where: { id }, select: { declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } });
      return a ? nomSource(a) : "automatisation supprimée";
    }
    default:
      return "source supprimée";
  }
}

async function journaliserEchecEvenement(ev: EvenementLu, erreur: unknown, dernier: boolean) {
  const source = await nomDeLaSource(ev).catch(() => "source illisible");
  return journaliser(ev.userId, "automatisation.echec", {
    declencheur: ev.type,
    source,
    erreur: messageCourt(erreur),
    essai: ev.essais,
    essaisMax: ESSAIS_MAX,
    dernier,
    origine: ev.origine,
  });
}

// Le membre est-il dans l'audience du workflow ? Jamais s'il porte un tag exclu ; sinon tous, ou seulement ceux qui ont
// au moins un des tags choisis ou un accès actif à l'un des groupes choisis (au moment du déclenchement).
async function dansAudience(w: Pick<WorkflowLu, "audienceRestreinte" | "audienceEtiquettes" | "audienceGroupes" | "exclusionEtiquettes">, userId: string) {
  const exclus = w.exclusionEtiquettes.map((e) => e.id);
  if (exclus.length && (await prisma.etiquetteMembre.count({ where: { userId, etiquetteId: { in: exclus } } }))) return false;
  if (!w.audienceRestreinte) return true;
  const tags = w.audienceEtiquettes.map((e) => e.id);
  if (tags.length && (await prisma.etiquetteMembre.count({ where: { userId, etiquetteId: { in: tags } } }))) return true;
  const groupes = w.audienceGroupes.map((g) => g.id);
  return Boolean(groupes.length && (await prisma.acces.count({ where: { userId, tagId: { in: groupes }, ...accesActif() } })));
}

// Trace commune des activités d'une exécution sur la fiche élève (lib/fiche-eleve.ts)
// `quand` : le déclencheur et la source de l'événement d'origine d'une exécution (ils ne suivent pas un changement du
// workflow pendant qu'elle attend) ; à défaut, ceux du workflow.
type Quand = { declencheur: EvenementLu["type"]; source: string };
function trace(w: WorkflowLu, chaine: { profondeur: number; origine: string | null }, etape?: EtapeLue, quand?: Quand): Prisma.InputJsonObject {
  const vue = etape ? vueEtape(etape) : null;
  return {
    automatisationId: w.id,
    nom: w.nom,
    declencheur: quand?.declencheur ?? w.declencheur,
    source: quand?.source ?? nomSource(w),
    niveau: chaine.profondeur + 1,
    origine: chaine.origine,
    ...(vue
      ? {
          etapeId: vue.id,
          etape: resumeEtape(vue),
          ...(vue.action ? { action: vue.action, cibles: ciblesDeLAction(vue).map((c) => c.nom) } : {}),
        }
      : {}),
  };
}

// Ce que désigne une action (groupes, tags, automatisations, module), pour la trace
function ciblesDeLAction(vue: EtapeVue) {
  if (!vue.action) return [];
  switch (CIBLES_DE_L_ACTION[vue.action]) {
    case "groupe":
      return vue.groupes;
    case "etiquette":
      return vue.etiquettes;
    case "automatisation":
      return vue.automatisations;
    case "module":
      return vue.module ? [vue.module] : [];
    case "aucune":
      return [];
  }
}

// Retenu sur l'événement : son exécution existe, il ne la recrée pas.
async function marquerFaite(evenementId: string, automatisationId: string) {
  await prisma.evenementAutomatisation
    .update({ where: { id: evenementId }, data: { faites: { push: automatisationId } } })
    .catch((e: unknown) => console.error("[automatisations] exécution non retenue", evenementId, automatisationId, e));
}

type RaisonArret = "boucle" | "profondeur" | "aucune_etape" | "aucune_action";
const MESSAGE_ARRET: Record<RaisonArret, string> = {
  boucle: "Déjà lancé dans cette chaîne.",
  profondeur: "Chaîne trop longue (3 niveaux au plus).",
  aucune_etape: "Aucune étape : l’automatisation n’a rien à faire.",
  aucune_action: "Aucune action : l’automatisation n’a rien à faire.",
};

// Les exécutions de l'événement, workflow par workflow. Rend leurs identifiants, à faire avancer une fois l'événement
// marqué. Une exécution arrêtée (boucle, chaîne trop longue) est créée déjà arrêtée, pour l'onglet Exécutions.
async function creerExecutions(ev: EvenementLu, chaine: ChaineAutomatisation, bilan: BilanAutomatisations) {
  const [eleve, workflows] = await Promise.all([
    prisma.user.findUnique({ where: { id: ev.userId }, select: { email: true } }),
    prisma.automatisation.findMany({ where: { declencheur: ev.type, active: true }, orderBy: { createdAt: "asc" }, select: CHAMPS_WORKFLOW }),
  ]);
  // Les workflows que l'événement concerne (même règle que pour écrire l'événement : lib/evenements-automatisations.ts)
  const concernes = workflows.filter((w) => automatisationConcernee(w, ev));
  // Élève supprimé entre-temps, ou compte d'aperçu d'un admin (lib/apercu.ts) : rien ne se déclenche.
  if (!eleve || eleve.email.endsWith(DOMAINE_APERCU)) return [];

  const ids: string[] = [];
  for (const w of concernes) {
    if (ev.faites.includes(w.id)) continue;
    // Créé, réactivé ou changé après l'événement : il ne vaut que pour ce qui arrive ensuite (rien du passé).
    if (w.actifDepuis > ev.createdAt) continue;
    if (!(await dansAudience(w, ev.userId))) {
      await marquerFaite(ev.id, w.id);
      continue;
    }
    const cle = `${w.id}:${ev.userId}`;
    const premiere = suiteDe(w.etapes, null, null)[0] ?? null;
    // Workflow actif vidé de ses étapes ou de ses actions (base modifiée, suppression concurrente) : il ne ferait rien ;
    // l'arrêt est compté, noté sur la fiche et au journal, comme une boucle.
    const raison: RaisonArret | null = chaine.deja.has(cle)
      ? "boucle"
      : chaine.profondeur >= PROFONDEUR_MAX
        ? "profondeur"
        : !premiere
          ? "aucune_etape"
          : !w.etapes.some((e) => e.type === "ACTION")
            ? "aucune_action"
            : null;
    const commun = { automatisationId: w.id, userId: ev.userId, evenementId: ev.id, profondeur: ev.profondeur, origine: ev.origine, silencieux: ev.silencieux };
    const donnees: Prisma.ExecutionAutomatisationUncheckedCreateInput = raison
      ? { ...commun, statut: "ARRETEE", derniereErreur: MESSAGE_ARRET[raison], termineeLe: new Date() }
      : { ...commun, statut: "EN_COURS", etapeId: premiere!.id, reprendreLe: new Date(Date.now() + GRACE_EXECUTION_MS) };
    let execution: { id: string };
    try {
      execution = await prisma.executionAutomatisation.create({ data: donnees, select: { id: true } });
    } catch (erreur) {
      // Déjà créée par un essai précédent dont la marque s'est perdue : on la reprend telle quelle
      if (!(erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")) throw erreur;
      execution = await prisma.executionAutomatisation.findUniqueOrThrow({
        where: { evenementId_automatisationId: { evenementId: ev.id, automatisationId: w.id } },
        select: { id: true },
      });
    }
    await marquerFaite(ev.id, w.id);
    if (raison) {
      bilan.arretees += 1;
      console.warn(`[automatisations] ${w.id} arrêté (${raison}) pour ${ev.userId}`, ev.id);
      const quand: Quand = { declencheur: ev.type, source: await nomDeLaSource(ev).catch(() => nomSource(w)) };
      if (!(await journaliser(ev.userId, "automatisation.arretee", { ...trace(w, chaine, undefined, quand), raison }))) bilan.tracesPerdues += 1;
      continue;
    }
    chaine.deja.add(cle);
    ids.push(execution.id);
  }
  return ids;
}

// ---------- Avancée d'une exécution ----------

type ExecutionLue = Prisma.ExecutionAutomatisationGetPayload<object>;
type EntreeJournal = { etapeId: string | null; resume: string; issue: string; le: string; erreur?: string };

// Prend l'exécution (verrou) si elle est en cours ou en attente, libre, et que son workflow est actif ; null sinon. Un
// workflow désactivé est en PAUSE : ses exécutions restent où elles sont et reprennent à sa réactivation.
async function prendreExecution(id: string): Promise<ExecutionLue | null> {
  const [ex] = await prisma.executionAutomatisation.updateManyAndReturn({
    where: {
      id,
      statut: { in: ["EN_COURS", "EN_ATTENTE"] },
      automatisation: { active: true },
      OR: [{ verrouLe: null }, { verrouLe: { lt: new Date(Date.now() - VERROU_PERDU_MS) } }],
    },
    data: { verrouLe: new Date() },
  });
  return ex ?? null;
}

const journalDe = (ex: ExecutionLue): EntreeJournal[] => (Array.isArray(ex.journal) ? (ex.journal as EntreeJournal[]) : []);
const ajouter = (ex: ExecutionLue, entree: EntreeJournal) => [...journalDe(ex), entree].slice(-JOURNAL_MAX) as Prisma.InputJsonArray;

// L'exécution a été arrêtée pendant qu'elle avançait (étape « sortir des automatisations » d'un autre workflow) : son
// statut n'est plus « en cours » ni « en attente », elle n'écrit plus rien et s'arrête là.
class ExecutionSortie extends Error {}
const EN_ROUTE = ["EN_COURS", "EN_ATTENTE"] as const;

// Écrit l'exécution seulement si elle est encore en route (sinon ExecutionSortie) : un arrêt venu d'ailleurs gagne
// toujours sur l'avancée en cours.
async function ecrireExecution(id: string, data: Prisma.ExecutionAutomatisationUncheckedUpdateManyInput): Promise<ExecutionLue> {
  const [ex] = await prisma.executionAutomatisation.updateManyAndReturn({ where: { id, statut: { in: [...EN_ROUTE] } }, data });
  if (!ex) throw new ExecutionSortie();
  return ex;
}

type Effet = { details: Prisma.InputJsonObject; suite: (() => Promise<BilanAutomatisations>) | null; emailNonEnvoye: boolean; emailSaute?: boolean };
type Contexte = {
  w: WorkflowLu;
  ex: ExecutionLue;
  // Déclencheur et source de l'événement d'origine (pas ceux, peut-être changés depuis, du workflow)
  quand: Quand;
  ev: { id: string; type: EvenementLu["type"]; sourceId: string | null; donnees: Prisma.JsonValue; cle: string | null; origine: string | null } | null;
  eleve: { email: string; name: string };
  chaine: ChaineAutomatisation;
};

// Fait avancer l'exécution depuis son étape courante jusqu'à une attente, une fin, un échec ou un arrêt ; chaque étape
// réussie est retenue avant la suivante (jamais rejouée). Les événements écrits par une étape (tag posé, groupe donné…)
// sont traités aussitôt, dans la même chaîne. Ne lève jamais : rend le bilan. `parent` : chaîne en cours (traitement
// immédiat d'un événement) ; sans elle (tour), une nouvelle chaîne au niveau de l'exécution.
export async function avancerExecution(id: string, parent?: ChaineAutomatisation): Promise<BilanAutomatisations> {
  const bilan = bilanVide();
  let ex: ExecutionLue | null;
  try {
    ex = await prendreExecution(id);
  } catch (erreur) {
    console.error("[automatisations] exécution non prise", id, erreur);
    bilan.echecs += 1;
    return bilan;
  }
  if (!ex) return bilan;
  const chaine: ChaineAutomatisation = parent
    ? { ...parent, profondeur: ex.profondeur }
    : { profondeur: ex.profondeur, deja: new Set([`${ex.automatisationId}:${ex.userId}`]), origine: ex.origine, silencieux: ex.silencieux };

  let ctx: Contexte;
  try {
    const [w, eleve, ev] = await Promise.all([
      prisma.automatisation.findUnique({ where: { id: ex.automatisationId }, select: CHAMPS_WORKFLOW }),
      prisma.user.findUnique({ where: { id: ex.userId }, select: { email: true, name: true } }),
      ex.evenementId
        ? prisma.evenementAutomatisation.findUnique({
            where: { id: ex.evenementId },
            select: { id: true, type: true, sourceId: true, donnees: true, cle: true, origine: true },
          })
        : null,
    ]);
    // Workflow ou membre supprimés : l'exécution part avec eux (cascade) ; rien à faire.
    if (!w || !eleve) return bilan;
    const quand: Quand = ev ? { declencheur: ev.type, source: await nomDeLaSource(ev) } : { declencheur: w.declencheur!, source: nomSource(w) };
    ctx = { w, ex, ev, eleve, chaine, quand };
  } catch (erreur) {
    console.error("[automatisations] exécution illisible, reprise au tour suivant", id, erreur);
    await liberer(id, ESPACEMENT_ESSAIS_MS[0]!);
    bilan.echecs += 1;
    return bilan;
  }

  for (let n = 0; n < ETAPES_PAR_AVANCEE; n++) {
    let fini: boolean;
    try {
      fini = await avancerUneEtape(ctx, bilan);
    } catch (erreur) {
      // Arrêtée ailleurs (sortie demandée par un autre workflow) : rien de plus à écrire
      if (erreur instanceof ExecutionSortie) return bilan;
      // Le moteur ne lève jamais (un webhook ou une action de l'admin ne doit pas échouer à cause d'un workflow) : erreur
      // imprévue (base injoignable pendant la marque d'une étape) journalisée, comptée, et l'exécution reprise dans 5 min.
      console.error(`[automatisations] exécution ${id} interrompue, reprise dans 5 min`, erreur);
      bilan.echecs += 1;
      await liberer(id, ESPACEMENT_ESSAIS_MS[0]!);
      return bilan;
    }
    if (fini) return bilan;
  }
  // Garde-fou : jamais atteint avec 50 étapes au plus ; la suite au tour suivant
  await liberer(id, 0);
  return bilan;
}

// Libère le verrou d'une exécution et la reprend dans `dansMs` ; un refus (base injoignable) reste au journal du serveur :
// le verrou expirera après 10 min.
async function liberer(id: string, dansMs: number) {
  await prisma.executionAutomatisation
    .updateMany({ where: { id, verrouLe: { not: null } }, data: { verrouLe: null, reprendreLe: new Date(Date.now() + dansMs) } })
    .catch((e: unknown) => console.error("[automatisations] verrou d'exécution non libéré (il expirera après 10 min)", id, e));
}

// Une étape : rend vrai si l'exécution s'arrête là (attente, fin, échec, arrêt), faux pour continuer.
async function avancerUneEtape(ctx: Contexte, bilan: BilanAutomatisations): Promise<boolean> {
  const { w, chaine } = ctx;
  // Garde avant toute étape : l'exécution est-elle encore en route ? Une étape précédente a pu lancer, dans la même chaîne,
  // un workflow qui la sort (« sortir d'automatisations ») : rien ne se fait alors, ni action ni trace (ExecutionSortie).
  // L'écriture renouvelle aussi le verrou.
  const ex = (ctx.ex = await ecrireExecution(ctx.ex.id, { verrouLe: new Date() }));
  const maintenant = new Date();
  const etape = ex.etapeId ? w.etapes.find((e) => e.id === ex.etapeId) : undefined;
  if (!etape) {
    // L'étape qu'elle attendait (ou la suivante) a été supprimée : arrêt propre, noté.
    await terminer(ctx, "ARRETEE", {
      etapeId: null,
      resume: ex.etapeResume ?? "Étape supprimée",
      issue: "arretee",
      le: maintenant.toISOString(),
      erreur: "Étape supprimée.",
    });
    bilan.arretees += 1;
    if (
      !(await journaliser(ex.userId, "automatisation.arretee", { ...trace(w, chaine, undefined, ctx.quand), raison: "etape_supprimee", etape: ex.etapeResume }))
    )
      bilan.tracesPerdues += 1;
    return true;
  }
  const vue = vueEtape(etape);
  const resume = resumeEtape(vue);
  const manque = problemesEtape(vue);

  try {
    // Objectif : vérifié avant chaque étape et à la reprise après une attente (pas pendant une attente prise avant l'heure).
    // Atteint, l'exécution se termine là.
    const objectif = objectifDe(w.etapes);
    const attenteEnCours = vue.type === "ATTENTE" && ex.attenteJusquA !== null && ex.attenteJusquA > maintenant;
    if (objectif && !attenteEnCours) {
      const vo = vueEtape(objectif);
      const manqueObjectif = problemesEtape(vo);
      if (manqueObjectif.length) throw new ErreurDefinitive(`Objectif à compléter : ${manqueObjectif.join(" ")}`);
      if (await evaluerCondition(vo, ex.userId)) {
        const phrase = phraseCondition(vo);
        await terminer(ctx, "TERMINEE", { etapeId: etape.id, resume: `Objectif atteint${FINE}: ${phrase}`, issue: "objectif", le: maintenant.toISOString() });
        if (!(await journaliser(ex.userId, "automatisation.objectif", { ...trace(w, chaine, undefined, ctx.quand), objectif: phrase, avant: resume })))
          bilan.tracesPerdues += 1;
        return true;
      }
    }

    if (manque.length) throw new ErreurDefinitive(`Étape à compléter : ${manque.join(" ")}`);

    if (vue.type === "ATTENTE") {
      if (!ex.attenteJusquA) {
        const ms = (vue.config.unite === "HEURES" ? 3_600_000 : 86_400_000) * (vue.config.quantite ?? 1);
        const fin = new Date(maintenant.getTime() + ms);
        ctx.ex = await ecrireExecution(ex.id, {
          statut: "EN_ATTENTE",
          attenteJusquA: fin,
          reprendreLe: fin,
          etapeResume: resume,
          verrouLe: null,
          journal: ajouter(ex, { etapeId: etape.id, resume, issue: "attente", le: maintenant.toISOString() }),
        });
        const duree = dureeAttente(vue.config.quantite ?? 1, vue.config.unite ?? "JOURS");
        if (!(await journaliser(ex.userId, "automatisation.attente", { ...trace(w, chaine, etape, ctx.quand), duree, reprise: fin.toISOString() })))
          bilan.tracesPerdues += 1;
        return true;
      }
      if (ex.attenteJusquA > maintenant) {
        // Pris avant l'heure : l'attente continue
        ctx.ex = await ecrireExecution(ex.id, { statut: "EN_ATTENTE", reprendreLe: ex.attenteJusquA, verrouLe: null });
        return true;
      }
      return passerA(ctx, etapeSuivante(w.etapes, etape), { etapeId: etape.id, resume, issue: "attente_terminee", le: maintenant.toISOString() });
    }

    if (vue.type === "CONDITION") {
      const oui = await evaluerCondition(vue, ex.userId);
      const branche: Branche = oui ? "OUI" : "NON";
      if (!(await journaliser(ex.userId, "automatisation.condition", { ...trace(w, chaine, etape, ctx.quand), resultat: oui }))) bilan.tracesPerdues += 1;
      return passerA(ctx, suiteDe(w.etapes, etape.id, branche)[0] ?? null, {
        etapeId: etape.id,
        resume,
        issue: oui ? "oui" : "non",
        le: maintenant.toISOString(),
      });
    }

    // ACTION
    const effet = await executerAction(ctx, etape, vue);
    bilan.appliquees += 1;
    if (effet.emailNonEnvoye) bilan.emailsNonEnvoyes += 1;
    if (effet.emailSaute) bilan.emailsSautes += 1;
    if (!(await journaliser(ex.userId, "automatisation.appliquee", { ...trace(w, chaine, etape, ctx.quand), ...effet.details }))) bilan.tracesPerdues += 1;
    const fini = await passerA(ctx, etapeSuivante(w.etapes, etape), { etapeId: etape.id, resume, issue: "faite", le: maintenant.toISOString() });
    // Ce que l'étape a déclenché (autres workflows), dans la même chaîne, une fois l'étape retenue
    if (effet.suite) {
      cumulerBilans(
        bilan,
        await effet.suite().catch((erreur: unknown) => {
          console.error(`[automatisations] suite de l'exécution ${ex.id} en échec (elle reste en attente, le tour la reprendra)`, erreur);
          return { ...bilanVide(), echecs: 1 };
        }),
      );
    }
    return fini;
  } catch (erreur) {
    if (erreur instanceof ExecutionSortie) throw erreur;
    await echecEtape(ctx, etape, resume, erreur, bilan);
    return true;
  }
}

// Retient l'étape faite et passe à la suivante (aucune : l'exécution est terminée). Rend vrai si elle est terminée.
async function passerA(ctx: Contexte, suivante: EtapeLue | null, entree: EntreeJournal): Promise<boolean> {
  const { ex } = ctx;
  if (!suivante) {
    await terminer(ctx, "TERMINEE", entree);
    return true;
  }
  ctx.ex = await ecrireExecution(ex.id, {
    statut: "EN_COURS",
    etapeId: suivante.id,
    etapeResume: entree.resume,
    attenteJusquA: null,
    essais: 0,
    premierEssaiLe: null,
    derniereErreur: null,
    journal: ajouter(ex, entree),
  });
  return false;
}

async function terminer(
  ctx: Contexte,
  statut: "TERMINEE" | "ARRETEE" | "ECHEC",
  entree: EntreeJournal,
  autres: Prisma.ExecutionAutomatisationUncheckedUpdateManyInput = {},
) {
  const { ex } = ctx;
  ctx.ex = await ecrireExecution(ex.id, {
    ...autres,
    statut,
    etapeResume: entree.resume,
    attenteJusquA: null,
    termineeLe: new Date(),
    verrouLe: null,
    ...(entree.erreur ? { derniereErreur: entree.erreur } : statut === "TERMINEE" ? { derniereErreur: null } : {}),
    journal: ajouter(ex, entree),
  });
}

// Échec d'une étape : quota (attente jusqu'à minuit UTC, sans compter d'essai), définitif (échec de l'exécution) ou
// temporaire (nouvel essai selon le calendrier, échec au dernier). Ne lève pas.
async function echecEtape(ctx: Contexte, etape: EtapeLue, resume: string, erreur: unknown, bilan: BilanAutomatisations) {
  const { w, ex, chaine } = ctx;
  const maintenant = new Date();
  const message = messageCourt(erreur);
  try {
    if (erreur instanceof ReportQuota) {
      bilan.emailsNonEnvoyes += 1;
      ctx.ex = await ecrireExecution(ex.id, {
        statut: "EN_ATTENTE",
        reprendreLe: erreur.reprise,
        derniereErreur: message,
        etapeResume: resume,
        verrouLe: null,
      });
      if (
        !(await journaliser(ex.userId, "automatisation.reportee", {
          ...trace(w, chaine, etape, ctx.quand),
          raison: "quota",
          reprise: erreur.reprise.toISOString(),
        }))
      )
        bilan.tracesPerdues += 1;
      return;
    }
    const definitive = erreur instanceof ErreurDefinitive;
    const essais = ex.essais + 1;
    const premier = ex.premierEssaiLe ?? maintenant;
    const espacement = ESPACEMENT_ESSAIS_MS[essais - 1] ?? ESPACEMENT_ESSAIS_MS.at(-1)!;
    const dernier = definitive || essais >= ESSAIS_MAX || maintenant.getTime() + espacement > premier.getTime() + DUREE_MAX_ESSAIS_MS;
    bilan.echecs += 1;
    console.error(
      `[automatisations] ${w.id} : étape ${etape.id} en échec ${definitive ? "définitif" : "temporaire"} pour ${ex.userId} (essai ${essais})`,
      ex.id,
      erreur,
    );
    if (dernier) {
      await terminer(
        ctx,
        "ECHEC",
        { etapeId: etape.id, resume, issue: "echec", le: maintenant.toISOString(), erreur: message },
        { essais, premierEssaiLe: premier },
      );
    } else {
      ctx.ex = await ecrireExecution(ex.id, {
        statut: "EN_ATTENTE",
        reprendreLe: new Date(maintenant.getTime() + espacement),
        essais,
        premierEssaiLe: premier,
        derniereErreur: message,
        etapeResume: resume,
        verrouLe: null,
      });
    }
    const details = {
      ...trace(w, chaine, etape, ctx.quand),
      erreur: message,
      essai: essais,
      essaisMax: ESSAIS_MAX,
      dernier,
      ...(definitive ? { definitive: true } : {}),
    };
    if (!(await journaliser(ex.userId, "automatisation.echec", details))) bilan.tracesPerdues += 1;
    // Achat abandonné : l'équipe est prévenue, une fois par achat.
    if (dernier && ctx.quand.declencheur === "OFFRE_ACHETEE" && ctx.ev) {
      const ev = ctx.ev;
      await alerterAbandonAchat({ id: ev.id, cle: ev.cle, userId: ex.userId, sourceId: ev.sourceId, origine: ev.origine }, message).catch((e: unknown) =>
        console.error("[automatisations] alerte d'abandon d'achat non envoyée", ex.id, e),
      );
    }
  } catch (e) {
    // Arrêtée ailleurs entre-temps : rien à noter
    if (e instanceof ExecutionSortie) return;
    // Marque non posée : le verrou expirera et le tour reprendra l'étape (actions idempotentes).
    console.error(`[automatisations] échec de l'exécution ${ex.id} non noté`, e);
  }
}

// Une condition « si / sinon » : vrai = branche « Oui »
async function evaluerCondition(e: EtapeVue, userId: string) {
  let vrai = false;
  switch (e.condition) {
    case "A_TAG":
      vrai = (await prisma.etiquetteMembre.count({ where: { userId, etiquetteId: e.etiquettes[0]!.id } })) > 0;
      break;
    case "A_GROUPE":
      vrai = (await prisma.acces.count({ where: { userId, tagId: e.groupes[0]!.id, ...accesActif() } })) > 0;
      break;
    case "FORMATION_TERMINEE": {
      // Comme lib/progression.ts : toutes les leçons comptées (jalons et modules optionnels exclus) terminées, au moins une
      const comptees = leconsComptees({ formationId: e.formation!.id });
      const [total, restantes] = await Promise.all([
        prisma.lecon.count({ where: comptees }),
        prisma.lecon.count({ where: { ...comptees, progressions: { none: { userId, statut: "TERMINEE" } } } }),
      ]);
      vrai = total > 0 && restantes === 0;
      break;
    }
    case "OFFRE_ACHETEE":
      vrai = (await prisma.acces.count({ where: { userId, offreId: e.offre!.id, origine: "ACHAT" } })) > 0;
      break;
    case "PROGRESSION_MIN": {
      // Même pourcentage que l'élève voit (lib/compte.ts) : terminées sur comptées (jalons et modules optionnels exclus),
      // arrondi à l'unité
      const comptees = leconsComptees({ formationId: e.formation!.id });
      const [total, terminees] = await Promise.all([
        prisma.lecon.count({ where: comptees }),
        prisma.lecon.count({ where: { ...comptees, progressions: { some: { userId, statut: "TERMINEE" } } } }),
      ]);
      vrai = total > 0 && Math.round((terminees / total) * 100) >= (e.config.seuil ?? 101);
      break;
    }
    case "LIVRABLE":
      vrai =
        (await prisma.depotAtelier.count({
          where: {
            userId,
            ...(e.lecon ? { leconId: e.lecon.id } : { lecon: { module: { formationId: e.formation!.id } } }),
            ...(e.config.livrable === "CORRIGE" ? { statut: "CORRIGE" } : {}),
          },
        })) > 0;
      break;
    case "CONNEXION": {
      if (e.config.connexion === "JAMAIS") {
        // Comme la liste des élèves : le lien magique passe emailVerified à vrai à la première connexion
        vrai = !(await prisma.user.findUnique({ where: { id: userId }, select: { emailVerified: true } }))?.emailVerified;
        break;
      }
      // Connecté : une leçon ouverte (VisiteJour, jour de Paris) ou une session utilisée dans la période
      const depuis = new Date(Date.now() - (e.config.jours ?? 1) * JOUR_MS);
      const [visites, sessions] = await Promise.all([
        prisma.visiteJour.count({ where: { userId, jour: { gte: new Date(depuis.toISOString().slice(0, 10)) } } }),
        prisma.session.count({ where: { userId, updatedAt: { gte: depuis } } }),
      ]);
      vrai = visites + sessions > 0;
      break;
    }
    case "ABONNEMENT_ACTIF":
      // Accès en cours payé par un abonnement Stripe (mensuel ou annuel, résiliation programmée comprise) ; un paiement en
      // plusieurs fois n'en est pas un
      vrai =
        (await prisma.acces.count({
          where: { userId, abonnementStripeId: { not: null }, echeancesFinPrevue: null, ...accesActif(), ...(e.groupes[0] ? { tagId: e.groupes[0].id } : {}) },
        })) > 0;
      break;
    case "PRESENT_LIVE":
      vrai = (await prisma.presenceLive.count({ where: { userId, evenementId: e.live!.id } })) > 0;
      break;
    case null:
      throw new ErreurDefinitive("Condition à choisir.");
  }
  return e.config.negation ? !vrai : vrai;
}

async function executerAction(ctx: Contexte, etape: EtapeLue, vue: EtapeVue): Promise<Effet> {
  const { w, ex, ev, eleve, chaine } = ctx;
  const enfant: ChaineAutomatisation = { ...chaine, profondeur: chaine.profondeur + 1 };
  const suiteEvenements: SuiteEvenements = { profondeur: enfant.profondeur, origine: chaine.origine, silencieux: chaine.silencieux };
  const { userId } = ex;
  const c = vue.config;
  const { declencheur, source } = ctx.quand;
  const libelle = libelleAutomatisation({ nom: w.nom, declencheur }, source);

  switch (vue.action) {
    case "DONNER_GROUPES":
    case "RETIRER_GROUPES": {
      // Exécution partie d'un tag ajouté ou retiré : l'accès porte la référence de CE tag (son retrait reprend ce qu'il a
      // donné), celui de l'événement d'origine même si le workflow a changé de déclencheur depuis
      const tagSource = (declencheur === "TAG_AJOUTE" || declencheur === "TAG_RETIRE") && ev?.sourceId ? { id: ev.sourceId, nom: source } : null;
      const tagIds = vue.groupes.map((g) => g.id);
      if (vue.action === "DONNER_GROUPES") {
        const r = await ouvrirAccesParAutomatisation({
          userId,
          etiquette: declencheur === "TAG_AJOUTE" ? tagSource : null,
          reference: referenceExecution(ex.id, etape.id),
          tagIds,
          dureeJours: c.dureeJours ?? null,
          envoyerEmail: c.envoyerEmail !== false && !chaine.silencieux,
          automatisation: libelle,
          suite: suiteEvenements,
        });
        return {
          details: {
            faits: r.ouverts.map((o) => o.tag),
            ouverts: r.ouverts.map((o) => ({ groupe: o.tag, issue: o.issue })),
            dureeJours: c.dureeJours ?? null,
            email: r.email,
            emailEnvoye: r.email === "envoye",
            ...(r.tagAbsent ? { tagAbsent: true } : {}),
          },
          // Les groupes que le membre n'avait pas : leurs workflows « groupe d'accès donné », dans la même chaîne
          suite: r.evenements.length ? () => traiterEvenements(r.evenements, enfant) : null,
          emailNonEnvoye: r.email === "quota" || r.email === "erreur",
        };
      }
      const r = await retirerAccesParAutomatisation({ userId, etiquette: declencheur === "TAG_RETIRE" ? tagSource : null, tagIds, automatisation: libelle });
      const retires = r.retires.map((x) => x.tagId);
      return {
        details: { faits: r.retires.map((x) => x.tag), ...(r.tagRepose ? { tagRepose: true } : {}) },
        suite: retires.length ? () => finsDAcces(userId, retires, enfant, suiteEvenements) : null,
        emailNonEnvoye: false,
      };
    }
    case "AJOUTER_TAGS":
    case "RETIRER_TAGS": {
      const ids = vue.etiquettes.map((e) => e.id);
      const ecrit =
        vue.action === "AJOUTER_TAGS"
          ? await ecrirePoses(ids, [userId], "AUTOMATISATION", null, suiteEvenements)
          : await ecrireRetraits(ids, [userId], null, suiteEvenements);
      const noms = new Map(vue.etiquettes.map((e) => [e.id, e.nom]));
      return {
        details: { faits: ecrit.faits.map((f) => noms.get(f.etiquetteId) ?? "") },
        suite: ecrit.evenements.length ? () => traiterEvenements(ecrit.evenements, enfant) : null,
        emailNonEnvoye: false,
      };
    }
    case "ENVOYER_EMAIL": {
      const email = await envoyerEmailAutomatisation({
        automatisationId: w.id,
        etape: { id: etape.id, emailObjet: c.emailObjet, emailMessage: c.emailMessage },
        executionId: ex.id,
        userId,
        silencieux: chaine.silencieux,
      });
      // L'objet tel que le membre l'a reçu (ou l'aurait reçu), prénom compris. Sauté (sans e-mail, désabonné, adresse
      // sans envoi) : compté à part, le bilan le signale.
      return {
        details: { email, objet: objetAvecPrenom(c.emailObjet ?? "", eleve.name.split(" ")[0] || undefined) },
        suite: null,
        emailNonEnvoye: false,
        emailSaute: email !== "envoye",
      };
    }
    case "ALERTER": {
      await mettreEnFileAlerte({ automatisationId: w.id, etapeId: etape.id, evenementId: ex.evenementId ?? ex.id, userId, declencheur, source });
      return { details: { alerte: "en_file" }, suite: null, emailNonEnvoye: false };
    }
    case "APPELER_URL": {
      const r = await appelerWebhookAutomatisation({
        automatisation: { id: w.id, nom: w.nom },
        etape: { id: etape.id, webhookUrl: c.webhookUrl, webhookSecret: etape.webhookSecret },
        evenement: { id: ex.evenementId ?? ex.id, type: declencheur, etapeId: etape.id, executionId: ex.id },
        membre: { id: userId, email: eleve.email, nom: eleve.name },
        source: { type: SOURCE_DU_DECLENCHEUR[declencheur], id: ev?.sourceId ?? null, nom: source },
        donnees: ev?.donnees ?? {},
      });
      // Pas de réponse en 2xx : échec définitif (adresse refusée, 4xx hors 408, 425 et 429) ou temporaire (nouvel essai).
      if (!r.ok) throw r.definitive ? new ErreurDefinitive(r.erreur ?? "Appel refusé.") : new Error(r.erreur ?? "Appel en échec.");
      return { details: { code: r.code, dureeMs: r.dureeMs }, suite: null, emailNonEnvoye: false };
    }
    case "SORTIR_AUTOMATISATIONS":
      return { details: await sortirDAutomatisations(ctx, vue, libelle), suite: null, emailNonEnvoye: false };
    case "PROLONGER_ACCES":
      return { details: await prolongerAcces(ctx, etape, vue, libelle), suite: null, emailNonEnvoye: false };
    case "NOTE_FICHE": {
      const texte = (c.note ?? "").replaceAll("{{prenom}}", eleve.name.split(" ")[0] || eleve.name);
      const { count } = await prisma.noteFiche.createMany({
        data: [
          {
            userId,
            texte,
            automatisationId: w.id,
            etapeId: etape.id,
            origine: `Automatisation ${citer({ nom: w.nom, libelle })}`,
            cle: `auto/${ex.id}:${etape.id}`,
          },
        ],
        skipDuplicates: true,
      });
      return { details: { note: texte.slice(0, 300), ...(count ? {} : { deja: true }) }, suite: null, emailNonEnvoye: false };
    }
    case "INSCRIRE_RAPPEL_LIVE":
      return { details: await inscrireRappelLive(userId, vue), suite: null, emailNonEnvoye: false };
    case "OUVRIR_MODULE": {
      const mod = etape.module!;
      const { count } = await prisma.ouvertureModule.createMany({
        data: [{ userId, moduleId: mod.id, automatisationId: w.id, origine: libelle }],
        skipDuplicates: true,
      });
      const differe = mod.ouvertureJours !== null || mod.ouvertureLe !== null;
      return {
        details: { module: mod.titre, formation: mod.formation.titre, issue: count ? (differe ? "ouvert" : "sans_delai") : "deja_ouvert" },
        suite: null,
        emailNonEnvoye: false,
      };
    }
    case null:
      throw new ErreurDefinitive("Action à choisir.");
  }
}

// « Sortir des automatisations » : arrête les exécutions en cours ou en attente de ce membre dans les automatisations
// choisies, ou dans toutes sauf celle-ci (en pause comprises). Statut ARRETEE, raison « sortie demandée par … », journal
// de l'exécution et fiche élève. Une exécution qui avance pendant ce temps s'arrête à sa prochaine écriture (ecrireExecution).
async function sortirDAutomatisations(ctx: Contexte, vue: EtapeVue, libelle: string): Promise<Prisma.InputJsonObject> {
  const { w, ex } = ctx;
  const choisies = vue.automatisations.map((a) => a.id).filter((id) => id !== w.id);
  if (vue.config.sortie !== "TOUTES" && !choisies.length) return { sorties: [], aucune: true };
  const cibles = await prisma.executionAutomatisation.findMany({
    where: {
      userId: ex.userId,
      statut: { in: [...EN_ROUTE] },
      id: { not: ex.id },
      automatisationId: vue.config.sortie === "TOUTES" ? { not: w.id } : { in: choisies },
    },
    select: {
      id: true,
      journal: true,
      etapeResume: true,
      automatisation: { select: { id: true, nom: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } },
    },
  });
  const par = citer({ nom: w.nom, libelle });
  const raison = `Sortie demandée par ${par}.`;
  const sorties: string[] = [];
  const maintenant = new Date();
  for (const c of cibles) {
    const journal = [
      ...(Array.isArray(c.journal) ? (c.journal as EntreeJournal[]) : []),
      { etapeId: null, resume: c.etapeResume ?? "Sortie", issue: "sortie", le: maintenant.toISOString(), erreur: raison },
    ].slice(-JOURNAL_MAX);
    const { count } = await prisma.executionAutomatisation.updateMany({
      where: { id: c.id, statut: { in: [...EN_ROUTE] } },
      data: {
        statut: "ARRETEE",
        derniereErreur: raison,
        attenteJusquA: null,
        termineeLe: maintenant,
        verrouLe: null,
        journal: journal as Prisma.InputJsonArray,
      },
    });
    if (!count) continue;
    const a = c.automatisation;
    const nom = libelleAutomatisation(a, nomSource(a));
    sorties.push(nom);
    await journaliser(ex.userId, "automatisation.arretee", {
      automatisationId: a.id,
      nom: a.nom,
      declencheur: a.declencheur,
      source: nomSource(a),
      raison: "sortie",
      par,
      etape: c.etapeResume,
    });
  }
  return { sorties, ...(sorties.length ? {} : { aucune: true }) };
}

// « Prolonger un accès » : N jours ajoutés à la fin de l'accès actif du membre à chaque groupe choisi. Laissé tel quel :
// un accès à vie (« déjà à vie »), un accès payé par un abonnement Stripe (Stripe fixe la fin) ; sans accès actif, rien.
// La fin repoussée remet `finTraiteeLe` à vide (comme tout accès rouvert ou prolongé) et ouvre une nouvelle échéance
// « accès qui expire bientôt » (sa clé porte la date de fin). Idempotent : une étape rejouée (marque perdue) ne prolonge
// pas deux fois (activité `acces.prolonge` à clé, écrite dans la même transaction). Pas de boucle « expire bientôt →
// prolonger » : une prolongation faite par un workflow parti de « accès qui expire bientôt » dont la nouvelle fin reste
// dans sa propre fenêtre (N jours) est marquée `sansNouvelleEcheance` ; le planificateur n'émet pas d'échéance de CE
// workflow pour cette fin-là (une fin repoussée hors de la fenêtre relance normalement l'échéance suivante).
async function prolongerAcces(ctx: Contexte, etape: EtapeLue, vue: EtapeVue, libelle: string): Promise<Prisma.InputJsonObject> {
  const { ex } = ctx;
  const userId = ex.userId;
  const jours = vue.config.jours ?? 0;
  const fenetre = ctx.quand.declencheur === "ACCES_EXPIRE_BIENTOT" && ctx.w.delaiJours ? ctx.w.delaiJours * JOUR_MS : null;
  const groupes: Prisma.InputJsonObject[] = [];
  for (const g of etape.groupes) {
    const cle = `auto/${ex.id}:${etape.id}:${g.id}`;
    const issue = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prolonger:${userId}:${g.id}`}))`;
      const deja = await tx.activite.findFirst({
        where: { userId, type: "acces.prolonge", details: { path: ["cle"], equals: cle } },
        select: { details: true },
      });
      if (deja) return { groupe: g.nom, issue: "prolonge", deja: true };
      const maintenant = new Date();
      const actifs = await tx.acces.findMany({
        where: { userId, tagId: g.id, ...accesActif(maintenant) },
        select: { id: true, fin: true, abonnementStripeId: true },
      });
      if (!actifs.length) return { groupe: g.nom, issue: "aucun_acces" };
      if (actifs.some((a) => a.fin === null && !a.abonnementStripeId)) return { groupe: g.nom, issue: "a_vie" };
      if (actifs.some((a) => a.abonnementStripeId)) return { groupe: g.nom, issue: "abonnement" };
      const dernier = actifs.toSorted((a, b) => b.fin!.getTime() - a.fin!.getTime())[0]!;
      const fin = new Date(dernier.fin!.getTime() + jours * JOUR_MS);
      await tx.acces.update({ where: { id: dernier.id }, data: { fin, finTraiteeLe: null } });
      const sansNouvelleEcheance = fenetre !== null && fin.getTime() <= maintenant.getTime() + fenetre ? ctx.w.id : null;
      await tx.activite.create({
        data: {
          userId,
          type: "acces.prolonge",
          details: {
            tag: g.nom,
            origine: "AUTOMATISATION",
            automatisation: libelle,
            fin: fin.toISOString(),
            jours,
            cle,
            accesId: dernier.id,
            finMs: fin.getTime(),
            ...(sansNouvelleEcheance ? { sansNouvelleEcheance } : {}),
          },
        },
      });
      return { groupe: g.nom, issue: "prolonge", fin: fin.toISOString() };
    });
    groupes.push(issue);
  }
  return { jours, groupes, faits: groupes.filter((g) => g.issue === "prolonge").map((g) => g.groupe as string) };
}

// « Inscrire au rappel du prochain live » : le prochain live encore assez loin pour son rappel (1 h avant) des groupes
// choisis, ou de tous les groupes du membre, parmi ceux auxquels il a un accès actif. Mêmes règles que « Me rappeler »
// (lib/rappels.ts : public du live, quota des rappels du jour) ; déjà inscrit : rien de plus ; quota du jour atteint :
// l'étape attend minuit UTC (ReportQuota) ; aucun live à venir : rien, et c'est noté.
async function inscrireRappelLive(userId: string, vue: EtapeVue): Promise<Prisma.InputJsonObject> {
  const { reglerRappel } = await import("@/lib/rappels");
  const { RAPPEL_AVANT_MS } = await import("@/lib/quota-email");
  const actifs = (await prisma.acces.findMany({ where: { userId, ...accesActif() }, select: { tagId: true } })).map((a) => a.tagId);
  const choisis = vue.groupes.map((g) => g.id);
  const groupes = choisis.length ? choisis.filter((id) => actifs.includes(id)) : actifs;
  const live = groupes.length
    ? await prisma.evenement.findFirst({
        where: { debut: { gt: new Date(Date.now() + RAPPEL_AVANT_MS) }, tags: { some: { id: { in: groupes } } } },
        orderBy: { debut: "asc" },
        select: { id: true, titre: true, debut: true },
      })
    : null;
  if (!live) return { issue: "aucun_live" };
  const deja = await prisma.rappelEvenement.count({ where: { evenementId: live.id, userId } });
  if (deja) return { issue: "deja", live: live.titre, debut: live.debut.toISOString() };
  const role = (await prisma.user.findUnique({ where: { id: userId }, select: { role: true } }))?.role ?? "ELEVE";
  const r = await reglerRappel({ id: userId, role: role === "ADMIN" ? "ADMIN" : "ELEVE" }, live.id, true);
  if (!r.ok) {
    if (r.raison === "quota") throw new ReportQuota(prochainMinuitUtc());
    // Live devenu invisible ou trop proche entre-temps : rien, et c'est noté
    return { issue: "refuse", live: live.titre, erreur: r.erreur };
  }
  return { issue: "inscrit", live: live.titre, debut: live.debut.toISOString() };
}

// Exécutions dues (fin d'une attente, nouvel essai, exécution interrompue) des workflows actifs : reprises par le tour,
// les plus anciennes d'abord. `avant` : budget de temps du tour ; le reste attend le tour suivant.
export async function reprendreExecutions(maintenant = new Date(), { avant }: { avant?: number } = {}) {
  const dues = await prisma.executionAutomatisation.findMany({
    where: {
      statut: { in: ["EN_COURS", "EN_ATTENTE"] },
      reprendreLe: { lte: maintenant },
      // Workflow en pause (désactivé) : ses exécutions attendent sa réactivation
      automatisation: { active: true },
      OR: [{ verrouLe: null }, { verrouLe: { lt: new Date(maintenant.getTime() - VERROU_PERDU_MS) } }],
    },
    orderBy: { reprendreLe: "asc" },
    take: LOT,
    select: { id: true },
  });
  const bilan = { ...bilanVide(), reprises: dues.length };
  for (const { id } of dues) {
    if (avant !== undefined && Date.now() > avant) break;
    cumulerBilans(bilan, await avancerExecution(id));
  }
  return bilan;
}

// ---------- Fins d'accès (déclencheur ACCES_TERMINE) ----------

const inactif = (maintenant: Date): Prisma.AccesWhereInput => ({ OR: [{ retireLe: { not: null } }, { fin: { lte: maintenant } }] });

// Réserve la fin des accès inactifs pas encore vus de cet élève à ce groupe (finTraiteeLe), sous verrou par élève et par
// groupe : deux tours (ou un tour et un appel direct) ne la voient qu'une fois. Si l'élève n'a plus aucun accès actif à ce
// groupe, l'événement « accès terminé » est écrit dans la même transaction (durable : la marque et l'événement partent
// ensemble). Rend les événements écrits (aucun si une autre voie le garde ouvert, ou sans automatisation).
async function reclamerFin(userId: string, tagId: string, maintenant: Date, suite: SuiteEvenements) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fin:${userId}:${tagId}`}))`;
    const { count } = await tx.acces.updateMany({ where: { userId, tagId, finTraiteeLe: null, ...inactif(maintenant) }, data: { finTraiteeLe: maintenant } });
    if (!count) return [];
    if (await tx.acces.findFirst({ where: { userId, tagId, ...accesActif(maintenant) }, select: { id: true } })) return [];
    return enregistrerEvenements(tx, [{ type: "ACCES_TERMINE", userId, sourceId: tagId, ...suite }]);
  });
}

// Un groupe à la fois : une réservation refusée (base injoignable) n'empêche pas les autres ; le tour reprend celle-là.
async function finsDAcces(userId: string, tagIds: string[], chaine: ChaineAutomatisation, suite: SuiteEvenements) {
  const bilan = bilanVide();
  for (const tagId of tagIds) {
    try {
      cumulerBilans(bilan, await traiterEvenements(await reclamerFin(userId, tagId, new Date(), suite), chaine));
    } catch (erreur) {
      console.error("[automatisations] fin d'accès non réservée", { userId, tagId }, erreur);
      bilan.echecs += 1;
    }
  }
  return bilan;
}

// Lot d'un tour : au-delà, le tour suivant continue.
const LOT = 500;

// Accès devenus inactifs (retirés, ou date de fin passée) dont la fin n'a pas encore été vue : chaque couple élève et
// groupe est réservé (avec son événement) puis traité. Un accès rouvert depuis (rétabli, prolongé, abonnement réglé)
// perd d'abord sa marque : sa prochaine fin redéclenchera. `userId` : un seul élève (appel direct après un retrait),
// sinon tous. Les accès terminés avant la mise en service sont marqués par la migration
// 20261101100000_etiquettes_automatisations : ils ne déclenchent rien. Une réservation refusée (base injoignable) ne
// marque rien : le tour suivant reprend ce couple ; une automatisation en échec, elle, est rejouée par son événement.
export async function traiterAccesTermines({ userId, maintenant = new Date(), avant }: { userId?: string; maintenant?: Date; avant?: number } = {}) {
  const pourEleve = userId ? { userId } : {};
  await prisma.acces.updateMany({ where: { ...pourEleve, finTraiteeLe: { not: null }, ...accesActif(maintenant) }, data: { finTraiteeLe: null } });
  const couples = await prisma.acces.findMany({
    where: { ...pourEleve, finTraiteeLe: null, ...inactif(maintenant) },
    distinct: ["userId", "tagId"],
    orderBy: [{ userId: "asc" }, { tagId: "asc" }],
    take: LOT,
    select: { userId: true, tagId: true },
  });
  // `fins` : événements « accès terminé » écrits (plus aucun accès actif au groupe, et une automatisation à appliquer)
  const bilan = { ...bilanVide(), fins: 0 };
  for (const c of couples) {
    try {
      const ids = await reclamerFin(c.userId, c.tagId, maintenant, { profondeur: 0, origine: "fin d’accès", silencieux: false });
      bilan.fins += ids.length;
      // Budget dépassé : la fin est réservée avec son événement, que le tour suivant applique
      cumulerBilans(bilan, await traiterEvenements(ids, undefined, { avant }));
    } catch (erreur) {
      console.error("[automatisations] fin d'accès non réservée", c, erreur);
      bilan.echecs += 1;
    }
  }
  return bilan;
}

// Événements en attente et dus (`prochainEssaiLe` passé : coupure, redéploiement, erreur de base, échec d'une
// automatisation, quota du jour) : repris par le tour, les plus anciens d'abord (traiterEvenement). `avant` : budget de
// temps du tour (les appels d'URL peuvent durer 5 s chacun) ; le reste attend le tour suivant.
export async function traiterEvenementsEnAttente(maintenant = new Date(), { avant }: { avant?: number } = {}) {
  const enAttente = await prisma.evenementAutomatisation.findMany({
    where: {
      traiteLe: null,
      prochainEssaiLe: { lte: maintenant },
      OR: [{ verrouLe: null }, { verrouLe: { lt: new Date(maintenant.getTime() - VERROU_PERDU_MS) } }],
    },
    orderBy: { prochainEssaiLe: "asc" },
    take: LOT,
    select: { id: true },
  });
  const bilan = { ...bilanVide(), rejoues: enAttente.length };
  cumulerBilans(
    bilan,
    await traiterEvenements(
      enAttente.map((e) => e.id),
      undefined,
      { avant },
    ),
  );
  return bilan;
}

// ---------- Déclencheurs différés (planificateur) ----------

const JOUR_MS = 86_400_000;

// Échéances arrivées des automatisations différées actives, écrites en événements (dus tout de suite) puis appliquées.
// Une clé par automatisation, membre et échéance : rien ne se rejoue d'un passage à l'autre. Les échéances antérieures à
// `actifDepuis` (création, réactivation, déclencheur changé) sont ignorées : rien du passé ne se rejoue. Comptes
// d'aperçu et administrateurs exclus.
// - N jours après l'arrivée dans un groupe : arrivée = début de la présence continue au groupe qui court encore (accès qui
//   se chevauchent ou se suivent sans trou ; un accès qui en relaie un autre ne la change pas, une vraie absence la
//   recommence) ; seulement si le membre y est encore à l'échéance (au passage du tour).
// - N jours sans connexion : dernière visite (`VisiteJour`, notée à l'ouverture d'une leçon) ou création du compte, pour
//   les membres qui ont eu au moins un accès ; une fois par période d'inactivité (la clé porte la dernière visite : rien
//   ne se rejoue tant que le membre ne revient pas).
// - N jours avant la fin d'un accès (2026-11-02) : la fin de la présence au groupe (la plus lointaine de ses accès actifs),
//   seulement si aucun accès actif à ce groupe n'est sans fin : un abonnement Stripe en cours non résilié n'a pas de fin
//   (lib/lab.ts ne pose une fin qu'à la résiliation ou à l'arrêt), un accès à vie non plus. Une fois par accès et par
//   date de fin (la clé porte la fin) : une fin repoussée ouvre une nouvelle échéance.
// - Question sans réponse depuis N heures (2026-11-02) : question d'élève (premier message d'un fil, ni équipe, ni admin)
//   sans réponse « équipe » à l'échéance ; une fois par question.
type Echeance = { userId: string; cle: string; echeance: Date; donnees: Prisma.InputJsonObject; origine: string };

async function echeancesDe(
  a: {
    id: string;
    declencheur: WorkflowLu["declencheur"];
    groupeSourceId: string | null;
    formationSourceId: string | null;
    delaiJours: number | null;
    delaiHeures: number | null;
    actifDepuis: Date;
  },
  maintenant: Date,
): Promise<Echeance[]> {
  const apercu = `%${DOMAINE_APERCU}`;
  if (a.declencheur === "QUESTION_SANS_REPONSE") {
    const delai = a.delaiHeures! * 3_600_000;
    const plusTot = new Date(a.actifDepuis.getTime() - delai);
    const plusTard = new Date(maintenant.getTime() - delai);
    if (plusTard < plusTot) return [];
    // Les questions déjà émises pour cette automatisation sont écartées dans la requête (sinon les LOT plus anciennes,
    // relues à chaque passage, cacheraient à jamais les nouvelles) ; les plus anciennes d'abord.
    const cle = `sans-reponse:${a.id}:`;
    const questions = await prisma.$queryRaw<{ id: string; userId: string; createdAt: Date; leconId: string; titre: string; formationId: string }[]>`
      SELECT c.id, c."userId", c."createdAt", c."leconId", l.titre, m."formationId"
      FROM "Commentaire" c
      JOIN "user" u ON u.id = c."userId"
      JOIN "Lecon" l ON l.id = c."leconId"
      JOIN "Module" m ON m.id = l."moduleId"
      WHERE c."parentId" IS NULL AND c."supprimeLe" IS NULL AND c.equipe = false
        AND u.role = 'ELEVE' AND u.email NOT LIKE ${apercu}
        AND c."createdAt" BETWEEN ${plusTot} AND ${plusTard}
        AND (${a.formationSourceId}::text IS NULL OR m."formationId" = ${a.formationSourceId})
        AND NOT EXISTS (SELECT 1 FROM "Commentaire" r WHERE r."parentId" = c.id AND r.equipe AND r."supprimeLe" IS NULL)
        AND NOT EXISTS (SELECT 1 FROM "EvenementAutomatisation" e WHERE e.cle = ${cle} || c.id)
      ORDER BY c."createdAt" ASC
      LIMIT ${LOT}`;
    return questions.map((q) => ({
      userId: q.userId,
      cle: `${cle}${q.id}`,
      echeance: new Date(q.createdAt.getTime() + delai),
      donnees: {
        sources: { formation: q.formationId, lecon: q.leconId },
        libelle: q.titre,
        commentaireId: q.id,
        leconId: q.leconId,
        delaiHeures: a.delaiHeures,
      },
      origine: `question sans réponse depuis ${a.delaiHeures} h`,
    }));
  }
  const delai = a.delaiJours! * JOUR_MS;
  const plusTot = new Date(a.actifDepuis.getTime() - delai);
  const plusTard = new Date(maintenant.getTime() - delai);
  if (a.declencheur === "ACCES_EXPIRE_BIENTOT") {
    // Échéance = fin − N jours, entre `actifDepuis` et maintenant : la fin tombe entre `actifDepuis + N` et `maintenant + N`
    const finMin = new Date(Math.max(a.actifDepuis.getTime() + delai, maintenant.getTime()));
    const finMax = new Date(maintenant.getTime() + delai);
    if (finMax < finMin) return [];
    const lignes = await prisma.$queryRaw<{ userId: string; tagId: string; fin: Date; accesId: string; nom: string }[]>`
      WITH actifs AS (
        SELECT ac.id, ac."userId", ac."tagId", ac.fin
        FROM "Acces" ac JOIN "user" u ON u.id = ac."userId"
        WHERE ac."retireLe" IS NULL AND (ac.fin IS NULL OR ac.fin > ${maintenant})
          AND u.role = 'ELEVE' AND u.email NOT LIKE ${apercu}
          AND (${a.groupeSourceId}::text IS NULL OR ac."tagId" = ${a.groupeSourceId})
      ), presences AS (
        SELECT "userId", "tagId", bool_or(fin IS NULL) AS "aVie", MAX(fin) AS fin FROM actifs GROUP BY "userId", "tagId"
      )
      SELECT p."userId", p."tagId", p.fin, t.nom,
        (SELECT x.id FROM actifs x WHERE x."userId" = p."userId" AND x."tagId" = p."tagId" AND x.fin = p.fin ORDER BY x.id LIMIT 1) AS "accesId"
      FROM presences p JOIN "Tag" t ON t.id = p."tagId"
      WHERE NOT p."aVie" AND p.fin BETWEEN ${finMin} AND ${finMax}`;
    // Fins posées par une prolongation de CE workflow restée dans sa fenêtre (boucle « expire bientôt → prolonger ») : pas
    // de nouvelle échéance pour elles
    const marquees = lignes.length
      ? await prisma.activite.findMany({
          where: {
            userId: { in: [...new Set(lignes.map((l) => l.userId))] },
            type: "acces.prolonge",
            details: { path: ["sansNouvelleEcheance"], equals: a.id },
          },
          select: { details: true },
        })
      : [];
    const exclues = new Set(
      marquees.map((m) => {
        const d = (m.details ?? {}) as { accesId?: unknown; finMs?: unknown };
        return `${String(d.accesId)}:${String(d.finMs)}`;
      }),
    );
    return lignes
      .filter((l) => !exclues.has(`${l.accesId}:${l.fin.getTime()}`))
      .map((l) => ({
        userId: l.userId,
        cle: `expire:${a.id}:${l.accesId}:${l.fin.toISOString()}`,
        echeance: new Date(l.fin.getTime() - delai),
        donnees: { sources: { groupes: [l.tagId] }, libelle: l.nom, accesId: l.accesId, fin: l.fin.toISOString(), delaiJours: a.delaiJours },
        origine: `${a.delaiJours} jours avant la fin de l’accès`,
      }));
  }
  if (plusTard < plusTot) return [];
  const lignes =
    a.declencheur === "DELAI_APRES_ACCES"
      ? // Présences continues au groupe (accès qui se chevauchent ou se suivent sans trou, « îlots ») ; l'arrivée est le
        // début de celle qui court encore : un accès qui en relaie un autre ne la change pas.
        await prisma.$queryRaw<{ userId: string; reference: Date }[]>`
          WITH periodes AS (
            SELECT ac."userId", ac."debut", COALESCE(LEAST(ac."fin", ac."retireLe"), 'infinity'::timestamp) AS "finPeriode"
            FROM "Acces" ac JOIN "user" u ON u.id = ac."userId"
            WHERE ac."tagId" = ${a.groupeSourceId} AND u.role = 'ELEVE' AND u.email NOT LIKE ${apercu}
          ), ordonnees AS (
            SELECT *, MAX("finPeriode") OVER (PARTITION BY "userId" ORDER BY "debut", "finPeriode" ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS "finAvant"
            FROM periodes
          ), ilots AS (
            SELECT *, SUM(CASE WHEN "finAvant" IS NULL OR "debut" > "finAvant" THEN 1 ELSE 0 END)
              OVER (PARTITION BY "userId" ORDER BY "debut", "finPeriode" ROWS UNBOUNDED PRECEDING) AS ilot
            FROM ordonnees
          ), presences AS (
            SELECT "userId", MIN("debut") AS reference, MAX("finPeriode") AS "finPresence" FROM ilots GROUP BY "userId", ilot
          )
          SELECT "userId", reference FROM presences
          WHERE "finPresence" > ${maintenant} AND reference BETWEEN ${plusTot} AND ${plusTard}`
      : await prisma.$queryRaw<{ userId: string; reference: Date }[]>`
          SELECT u.id AS "userId", COALESCE(MAX(v.jour)::timestamp, u."createdAt") AS reference
          FROM "user" u LEFT JOIN "VisiteJour" v ON v."userId" = u.id
          WHERE u.role = 'ELEVE' AND u.email NOT LIKE ${apercu}
            AND EXISTS (SELECT 1 FROM "Acces" ac WHERE ac."userId" = u.id)
          GROUP BY u.id
          HAVING COALESCE(MAX(v.jour)::timestamp, u."createdAt") BETWEEN ${plusTot} AND ${plusTard}`;
  return lignes.map((l) => ({
    userId: l.userId,
    cle: `${a.declencheur === "INACTIF" ? "inactif" : "delai"}:${a.id}:${l.userId}:${l.reference.toISOString()}`,
    echeance: new Date(l.reference.getTime() + delai),
    donnees: { echeance: new Date(l.reference.getTime() + delai).toISOString(), delaiJours: a.delaiJours },
    origine: a.declencheur === "INACTIF" ? `${a.delaiJours} jours sans connexion` : `${a.delaiJours} jours après l’arrivée`,
  }));
}

export async function planifierDelais(maintenant = new Date(), { avant }: { avant?: number } = {}) {
  const differees = await prisma.automatisation.findMany({
    where: {
      active: true,
      OR: [
        { declencheur: { in: ["DELAI_APRES_ACCES", "INACTIF", "ACCES_EXPIRE_BIENTOT"] }, delaiJours: { not: null } },
        { declencheur: "QUESTION_SANS_REPONSE", delaiHeures: { not: null } },
      ],
    },
    select: { id: true, declencheur: true, groupeSourceId: true, formationSourceId: true, delaiJours: true, delaiHeures: true, actifDepuis: true },
  });
  const bilan = { ...bilanVide(), planifies: 0 };
  for (const a of differees) {
    let echeances: Echeance[];
    try {
      echeances = await echeancesDe(a, maintenant);
    } catch (erreur) {
      console.error(`[automatisations] échéances de ${a.id} non lues`, erreur);
      bilan.echecs += 1;
      continue;
    }
    if (!echeances.length) continue;
    const evenements: EvenementACreer[] = echeances.map((e) => ({
      type: a.declencheur!,
      userId: e.userId,
      sourceId: a.id,
      cle: e.cle,
      donnees: { ...e.donnees, echeance: e.echeance.toISOString() },
      origine: e.origine,
      prevuLe: e.echeance,
    }));
    try {
      const ids = await prisma.$transaction((tx) => enregistrerEvenements(tx, evenements));
      bilan.planifies += ids.length;
      // Budget dépassé : les événements écrits (dus) attendent le tour suivant
      cumulerBilans(bilan, await traiterEvenements(ids, undefined, { avant }));
    } catch (erreur) {
      console.error(`[automatisations] échéances de ${a.id} non écrites`, erreur);
      bilan.echecs += 1;
    }
  }
  return bilan;
}

const TOUR_MS = 60_000;
// Planificateur des déclencheurs différés : toutes les 10 minutes (les délais se comptent en jours)
const PLANIFICATION_MS = 10 * 60_000;
// Budgets de temps d'un tour (les appels d'URL durent jusqu'à 5 s chacun) : au-delà, plus aucun événement n'est commencé
// dans l'étape, le reste attend le tour suivant ; les fins d'accès et les alertes passent ainsi à chaque tour.
const BUDGET_FINS_MS = 15_000;
const BUDGET_DELAIS_MS = 15_000;
const BUDGET_REJEU_MS = 20_000;
const BUDGET_EXECUTIONS_MS = 20_000;
// Un tour encore en cours depuis plus de 5 min (sautés entre-temps) : le dire au journal
const TOUR_BLOQUE_MS = 5 * 60_000;
const globale = globalThis as unknown as { tourAutomatisations?: ReturnType<typeof setInterval> };

// Une étape du tour : son échec est journalisé sans empêcher les suivantes.
async function etape<T>(nom: string, travail: () => Promise<T>, defaut: T): Promise<{ resultat: T; echoue: boolean }> {
  try {
    return { resultat: await travail(), echoue: false };
  } catch (erreur) {
    const org = organismeCourant();
    console.error(`[automatisations${org.unique ? "" : ` ${org.slug}`}] tour : étape ${nom} en échec`, erreur);
    return { resultat: defaut, echoue: true };
  }
}

// Tour des automatisations (instrumentation.ts), chaque minute : fins d'accès, alertes regroupées, échéances des
// déclencheurs différés (toutes les 10 minutes), événements en attente et dus, puis exécutions dues (fin d'une attente,
// nouvel essai) ; chaque étape à part, avec son budget.
export function demarrerTourAutomatisations() {
  if (globale.tourAutomatisations) return;
  let debutTour: number | null = null;
  let signaleBloqueLe = 0;
  // Dernière planification réussie, par organisme
  const dernierePlanification = new Map<string, number>();
  const tourOrganisme = async () => {
    const courant = organismeCourant();
    const org = courant.id;
    const qui = courant.unique ? "" : ` ${courant.slug}`;
    const fins = await etape("fins d'accès", () => traiterAccesTermines({ avant: Date.now() + BUDGET_FINS_MS }), { ...bilanVide(), fins: 0 });
    const alertes = await etape("alertes", () => envoyerAlertesEnAttente(), 0);
    const planifier = Date.now() - (dernierePlanification.get(org) ?? 0) >= PLANIFICATION_MS;
    const delais = planifier
      ? await etape("délais", () => planifierDelais(new Date(), { avant: Date.now() + BUDGET_DELAIS_MS }), { ...bilanVide(), planifies: 0 })
      : { resultat: { ...bilanVide(), planifies: 0 }, echoue: false };
    if (planifier && !delais.echoue) dernierePlanification.set(org, Date.now());
    const rejeu = await etape("rejeu", () => traiterEvenementsEnAttente(new Date(), { avant: Date.now() + BUDGET_REJEU_MS }), { ...bilanVide(), rejoues: 0 });
    const executions = await etape("exécutions", () => reprendreExecutions(new Date(), { avant: Date.now() + BUDGET_EXECUTIONS_MS }), {
      ...bilanVide(),
      reprises: 0,
    });
    const total = [fins, delais, rejeu, executions].reduce((t, e) => cumulerBilans(t, e.resultat), bilanVide());
    const etapesEchouees = [fins, alertes, delais, rejeu, executions].filter((e) => e.echoue).length;
    if (
      fins.resultat.fins ||
      delais.resultat.planifies ||
      rejeu.resultat.rejoues ||
      executions.resultat.reprises ||
      alertes.resultat ||
      total.echecs ||
      etapesEchouees
    ) {
      const resume = `[automatisations${qui}] tour : ${fins.resultat.fins} fin(s) d'accès, ${delais.resultat.planifies} échéance(s), ${rejeu.resultat.rejoues} événement(s) rejoué(s), ${executions.resultat.reprises} exécution(s) reprise(s), ${alertes.resultat} alerte(s) envoyée(s) ; ${total.appliquees} action(s) faite(s), ${total.arretees} arrêtée(s), ${total.echecs} en échec (fins ${fins.resultat.echecs}, délais ${delais.resultat.echecs}, rejeu ${rejeu.resultat.echecs}, exécutions ${executions.resultat.echecs}), ${total.emailsNonEnvoyes} e-mail(s) retenu(s), ${total.emailsSautes} sauté(s)${etapesEchouees ? `, ${etapesEchouees} étape(s) en échec` : ""}`;
      if (total.echecs || total.arretees || total.tracesPerdues || etapesEchouees) console.warn(resume);
      else console.info(resume);
    }
    // Toutes les étapes en échec (base injoignable) : l'erreur remonte au coupe-circuit de pourChaqueOrganisme, qui
    // suspend ce tour pour cet organisme au lieu de le retenter chaque minute
    if (etapesEchouees === 5) throw new Error(`[automatisations${qui}] toutes les étapes du tour en échec`);
  };
  const tour = async () => {
    if (debutTour !== null) {
      const depuis = Date.now() - debutTour;
      if (depuis > TOUR_BLOQUE_MS && Date.now() - signaleBloqueLe > TOUR_BLOQUE_MS) {
        signaleBloqueLe = Date.now();
        console.warn(`[automatisations] tour sauté : le précédent tourne depuis ${Math.round(depuis / 60_000)} min`);
      }
      return;
    }
    debutTour = Date.now();
    try {
      await pourChaqueOrganisme("automatisations", tourOrganisme);
    } finally {
      debutTour = null;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[automatisations] tour en échec", erreur));
  globale.tourAutomatisations = setInterval(lancer, TOUR_MS);
  globale.tourAutomatisations.unref();
  lancer();
}
