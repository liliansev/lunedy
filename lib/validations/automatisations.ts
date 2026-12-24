import { z } from "zod";
import { FINE, guillemets, INSECABLE } from "@/lib/typographie";
import { adresseIpRefusee, hoteLocal } from "@/lib/validations/adresse-ip";

// Automatisations (lib/automatisations.ts) : des workflows à la manière de Circle, « quand <déclencheur> sur <source>, pour
// <audience> », puis des étapes : actions à la suite, attentes, conditions « si / sinon ». Dans les textes : « tag » =
// étiquette (modèle Etiquette), « groupe d'accès » = modèle Tag. Toutes les actions suivent tous les déclencheurs
// (2026-11-02) ; « retirer des groupes » ne retire que des accès donnés par une automatisation.

export const DECLENCHEURS = [
  "TAG_AJOUTE",
  "TAG_RETIRE",
  "OFFRE_ACHETEE",
  "ACCES_DONNE",
  "ACCES_TERMINE",
  "FORMATION_TERMINEE",
  "MODULE_TERMINE",
  "DELAI_APRES_ACCES",
  "INACTIF",
  // Extension du 2026-11-02 (lib/declencheurs-automatisations.ts pour ceux émis par leur domaine)
  "ACCES_EXPIRE_BIENTOT",
  "LIVRABLE_DEPOSE",
  "LIVRABLE_CORRIGE",
  "PROGRESSION_ATTEINTE",
  "PAIEMENT_ECHOUE",
  "LIVE_PRESENT",
  "LIVE_ABSENT",
  "QUESTION_POSEE",
  "QUESTION_SANS_REPONSE",
  "QUIZ_ECHOUE",
] as const;
export const ACTIONS = [
  "DONNER_GROUPES",
  "RETIRER_GROUPES",
  "AJOUTER_TAGS",
  "RETIRER_TAGS",
  "ENVOYER_EMAIL",
  "ALERTER",
  "APPELER_URL",
  "SORTIR_AUTOMATISATIONS",
  "PROLONGER_ACCES",
  "NOTE_FICHE",
  "INSCRIRE_RAPPEL_LIVE",
  "OUVRIR_MODULE",
] as const;
export type Declencheur = (typeof DECLENCHEURS)[number];
export type ActionAuto = (typeof ACTIONS)[number];

// Nature de la source selon le déclencheur : une ou plusieurs (livrable d'une leçon ou de toute une formation…), aucune
// (tous les membres). Une source facultative (SOURCE_FACULTATIVE) laissée vide vaut pour toutes.
export type GenreSource = "etiquette" | "offre" | "groupe" | "formation" | "module" | "lecon" | "live";
export const GENRES_SOURCE: Record<Declencheur, readonly GenreSource[]> = {
  TAG_AJOUTE: ["etiquette"],
  TAG_RETIRE: ["etiquette"],
  OFFRE_ACHETEE: ["offre"],
  ACCES_DONNE: ["groupe"],
  ACCES_TERMINE: ["groupe"],
  FORMATION_TERMINEE: ["formation"],
  MODULE_TERMINE: ["module"],
  DELAI_APRES_ACCES: ["groupe"],
  INACTIF: [],
  ACCES_EXPIRE_BIENTOT: ["groupe"],
  LIVRABLE_DEPOSE: ["formation", "lecon"],
  LIVRABLE_CORRIGE: ["formation", "lecon"],
  PROGRESSION_ATTEINTE: ["formation"],
  PAIEMENT_ECHOUE: ["groupe", "offre"],
  LIVE_PRESENT: ["groupe", "live"],
  LIVE_ABSENT: ["groupe", "live"],
  QUESTION_POSEE: ["formation"],
  QUESTION_SANS_REPONSE: ["formation"],
  QUIZ_ECHOUE: ["formation", "lecon"],
};
export const SOURCE_FACULTATIVE: readonly Declencheur[] = [
  "ACCES_EXPIRE_BIENTOT",
  "LIVRABLE_DEPOSE",
  "LIVRABLE_CORRIGE",
  "PAIEMENT_ECHOUE",
  "LIVE_PRESENT",
  "LIVE_ABSENT",
  "QUESTION_POSEE",
  "QUESTION_SANS_REPONSE",
  "QUIZ_ECHOUE",
];
export const sourceFacultative = (d: Declencheur) => SOURCE_FACULTATIVE.includes(d);
// Genre principal de la source (« aucune » : sans source), pour le corps d'un appel d'URL et les écrans qui n'en
// connaissent qu'un
export const SOURCE_DU_DECLENCHEUR = Object.fromEntries(DECLENCHEURS.map((d) => [d, GENRES_SOURCE[d][0] ?? "aucune"])) as Record<Declencheur, GenreSource | "aucune">;
export type GenreCible = "groupe" | "etiquette" | "automatisation" | "module" | "aucune";
export const CIBLES_DE_L_ACTION = {
  DONNER_GROUPES: "groupe",
  RETIRER_GROUPES: "groupe",
  AJOUTER_TAGS: "etiquette",
  RETIRER_TAGS: "etiquette",
  ENVOYER_EMAIL: "aucune",
  ALERTER: "aucune",
  APPELER_URL: "aucune",
  SORTIR_AUTOMATISATIONS: "automatisation",
  PROLONGER_ACCES: "groupe",
  NOTE_FICHE: "aucune",
  // Facultatifs : sans groupe choisi, le prochain live des groupes du membre
  INSCRIRE_RAPPEL_LIVE: "groupe",
  OUVRIR_MODULE: "module",
} as const satisfies Record<ActionAuto, GenreCible>;
// Actions dont les cibles peuvent rester vides
export const CIBLES_FACULTATIVES: readonly ActionAuto[] = ["INSCRIRE_RAPPEL_LIVE"];
// Déclencheurs écrits par le planificateur du tour, à leur échéance ; leur événement désigne l'automatisation elle-même
// (son délai lui est propre)
export const DECLENCHEURS_DIFFERES = ["DELAI_APRES_ACCES", "INACTIF", "ACCES_EXPIRE_BIENTOT", "QUESTION_SANS_REPONSE"] as const satisfies readonly Declencheur[];
export const estDiffere = (d: Declencheur) => (DECLENCHEURS_DIFFERES as readonly Declencheur[]).includes(d);
// Délai en jours (après l'arrivée, sans connexion, avant la fin d'un accès) ou en heures (question sans réponse)
export const DELAI_EN_JOURS = ["DELAI_APRES_ACCES", "INACTIF", "ACCES_EXPIRE_BIENTOT"] as const satisfies readonly Declencheur[];
export const delaiEnJours = (d: Declencheur): d is (typeof DELAI_EN_JOURS)[number] => (DELAI_EN_JOURS as readonly Declencheur[]).includes(d);
export const delaiEnHeures = (d: Declencheur) => d === "QUESTION_SANS_REPONSE";
// Seuil du déclencheur : pourcentage atteint (25, 50, 75 ou une valeur de 1 à 99), essais échoués à un quiz (1 à 10)
export const BORNES_SEUIL = { PROGRESSION_ATTEINTE: { min: 1, max: 99 }, QUIZ_ECHOUE: { min: 1, max: 10 } } as const;
export const aSeuil = (d: Declencheur): d is keyof typeof BORNES_SEUIL => d in BORNES_SEUIL;

export const LIBELLE_DECLENCHEUR: Record<Declencheur, string> = {
  TAG_AJOUTE: "Tag ajouté",
  TAG_RETIRE: "Tag retiré",
  OFFRE_ACHETEE: "Offre achetée",
  ACCES_DONNE: "Groupe d’accès donné",
  ACCES_TERMINE: "Accès à un groupe terminé",
  FORMATION_TERMINEE: "Formation terminée",
  MODULE_TERMINE: "Module terminé",
  DELAI_APRES_ACCES: "Jours après l’arrivée dans un groupe",
  INACTIF: "Jours sans connexion",
  ACCES_EXPIRE_BIENTOT: "Accès qui expire bientôt",
  LIVRABLE_DEPOSE: "Livrable déposé",
  LIVRABLE_CORRIGE: "Livrable corrigé",
  PROGRESSION_ATTEINTE: "Progression atteinte",
  PAIEMENT_ECHOUE: "Paiement échoué",
  LIVE_PRESENT: "Présent à un live",
  LIVE_ABSENT: "Absent à un live",
  QUESTION_POSEE: "Question posée",
  QUESTION_SANS_REPONSE: "Question sans réponse",
  QUIZ_ECHOUE: "Quiz échoué",
};
export const LIBELLE_ACTION: Record<ActionAuto, string> = {
  DONNER_GROUPES: "Donner des groupes d’accès",
  RETIRER_GROUPES: "Retirer des groupes d’accès",
  AJOUTER_TAGS: "Ajouter des tags",
  RETIRER_TAGS: "Retirer des tags",
  ENVOYER_EMAIL: "Envoyer un e‑mail au membre",
  ALERTER: "M’envoyer une alerte",
  APPELER_URL: "Appeler une URL",
  SORTIR_AUTOMATISATIONS: "Sortir d’autres automatisations",
  PROLONGER_ACCES: "Prolonger un accès",
  NOTE_FICHE: "Noter sur la fiche",
  INSCRIRE_RAPPEL_LIVE: "Inscrire au rappel du prochain live",
  OUVRIR_MODULE: "Ouvrir un module",
};

// Une automatisation dans une phrase : son nom entre guillemets, sinon sa description, qui en contient déjà
// (« Tag retiré « Bootcamp » » serait illisible).
export const citer = (a: { nom: string | null; libelle: string }) => (a.nom ? guillemets(a.nom) : a.libelle);

// Bilan d'automatisations appliquées pour un geste (pose de tags, achat, tour) : partagé par le moteur, les actions et
// les écrans. `emailsNonEnvoyes` : e-mails d'accès ou écrits par l'équipe, retenus par le quota du jour ou refusés par Resend ; `tracesPerdues` :
// activités qui n'ont pas pu être écrites sur la fiche élève (le détail reste au journal du serveur).
// `emailsSautes` : e-mails écrits par l'équipe qui ne partent pas et ne partiront pas (opération sans e-mail, membre qui
// a coupé ces e-mails, adresse sans envoi).
export type BilanAutomatisations = {
  appliquees: number;
  arretees: number;
  echecs: number;
  emailsNonEnvoyes: number;
  emailsSautes: number;
  tracesPerdues: number;
};
export const bilanVide = (): BilanAutomatisations => ({ appliquees: 0, arretees: 0, echecs: 0, emailsNonEnvoyes: 0, emailsSautes: 0, tracesPerdues: 0 });
export function cumulerBilans<T extends BilanAutomatisations>(cumul: T, b: BilanAutomatisations): T {
  cumul.appliquees += b.appliquees;
  cumul.arretees += b.arretees;
  cumul.echecs += b.echecs;
  cumul.emailsNonEnvoyes += b.emailsNonEnvoyes;
  cumul.emailsSautes += b.emailsSautes;
  cumul.tracesPerdues += b.tracesPerdues;
  return cumul;
}
// Quelque chose mérite l'attention de l'admin (toast d'avertissement plutôt que de succès)
export const bilanInquietant = (b: BilanAutomatisations) =>
  b.echecs > 0 || b.arretees > 0 || b.emailsNonEnvoyes > 0 || b.emailsSautes > 0 || b.tracesPerdues > 0;
// Une phrase pour un toast : « 2 automatisations appliquées, 1 en échec (nouvel essai dans quelques minutes) … » ; rien
// si aucune automatisation ne s'est appliquée ni n'a échoué.
export function phraseBilan(b: BilanAutomatisations) {
  const n = (k: number, un: string, plusieurs: string) => `${k} ${k > 1 ? plusieurs : un}`;
  const parties = [
    b.appliquees ? n(b.appliquees, "automatisation appliquée", "automatisations appliquées") : "",
    b.arretees ? n(b.arretees, "arrêtée (chaîne trop longue ou boucle)", "arrêtées (chaîne trop longue ou boucle)") : "",
    b.echecs ? `${b.echecs} en échec (nouvel essai prévu, ou abandon)` : "",
    b.emailsNonEnvoyes ? n(b.emailsNonEnvoyes, "e‑mail retenu ou refusé", "e‑mails retenus ou refusés") : "",
    b.emailsSautes
      ? n(b.emailsSautes, "e‑mail de l’équipe sauté (sans e‑mail, désabonné ou adresse sans envoi)", "e‑mails de l’équipe sautés (sans e‑mail, désabonnés ou adresses sans envoi)")
      : "",
    b.tracesPerdues ? n(b.tracesPerdues, "activité non notée", "activités non notées") : "",
  ].filter(Boolean);
  return parties.length ? `${parties.join(", ")}, détail sur la fiche.` : undefined;
}

// Durée d'un accès donné par une automatisation : de 1 jour à 10 ans ; vide : à vie (tant que le tag reste posé)
export const DUREE_MAX_JOURS = 3650;
export const MAX_CIBLES = 20;
// Délais des déclencheurs différés : 1 à 365 jours après l'arrivée dans un groupe, 3 à 365 jours sans connexion, 1 à 90
// jours avant la fin d'un accès ; 1 à 720 heures sans réponse à une question
export const BORNES_DELAI = { DELAI_APRES_ACCES: { min: 1, max: 365 }, INACTIF: { min: 3, max: 365 }, ACCES_EXPIRE_BIENTOT: { min: 1, max: 90 } } as const;
export const BORNES_DELAI_HEURES = { min: 1, max: 720 } as const;
// Prolonger un accès : 1 à 365 jours ; connexion récente : 1 à 365 jours ; note sur la fiche : 2 000 caractères
export const BORNES_JOURS = { min: 1, max: 365 } as const;
export const NOTE_MAX = 2_000;
export const OBJET_MAX = 150;
export const MESSAGE_MAX = 10_000;
export const ALERTE_MAX = 1_000;

const id = z.string().min(1).max(40);
const texteFacultatif = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au plus.`)
    .nullish()
    .transform((t) => t || null);

// Adresse d'un appel d'URL : https seulement, sans identifiants, et pas une adresse locale ou privée écrite telle quelle
// (un nom est vérifié à chaque appel, après résolution DNS : lib/webhook-automatisation.ts).
export const urlWebhookSchema = z
  .string()
  .trim()
  .max(500, "500 caractères au plus.")
  .pipe(z.url({ protocol: /^https$/, error: "Une adresse complète en https://, par exemple https://n8n.exemple.fr/webhook/…" }))
  // Zod 4 passe aux raffinements même quand z.url() a échoué : sans adresse lisible, ils ne disent rien (l'erreur de
  // z.url() suffit) au lieu de lever.
  .refine((u) => {
    if (!URL.canParse(u)) return true;
    const url = new URL(u);
    return !url.username && !url.password;
  }, "Pas d’identifiant dans l’adresse : n8n et Make vérifient la signature.")
  .refine((u) => {
    if (!URL.canParse(u)) return true;
    const hote = new URL(u).hostname.replace(/^\[|\]$/g, "");
    return /^[\d.]+$|:/.test(hote) ? !adresseIpRefusee(hote) : !hoteLocal(hote);
  }, "Adresse locale ou privée refusée : l’URL doit être joignable sur Internet.");

export const automatisationIdSchema = z.object({ id });
export const activerAutomatisationSchema = z.object({ id, active: z.boolean() });

// Aperçu de l'e-mail dans la fenêtre de l'automatisation (rendu par le serveur, gabarit des e-mails du projet)
export const apercuEmailSchema = z.object({
  objet: z.string().max(OBJET_MAX * 2).default(""),
  message: z.string().max(MESSAGE_MAX * 2).default(""),
});

// ---------- Workflows : déclencheur, audience, étapes (2026-11-02) ----------

export const TYPES_ETAPE = ["ACTION", "ATTENTE", "CONDITION"] as const;
export type TypeEtape = (typeof TYPES_ETAPE)[number];
// L'objectif d'une automatisation est rangé comme une étape (même réglages qu'une condition), hors de l'arbre
export type TypeEtapeLue = TypeEtape | "OBJECTIF";
export const BRANCHES = ["OUI", "NON"] as const;
export type Branche = (typeof BRANCHES)[number];
export const CONDITIONS = [
  "A_TAG",
  "A_GROUPE",
  "FORMATION_TERMINEE",
  "OFFRE_ACHETEE",
  "PROGRESSION_MIN",
  "LIVRABLE",
  "CONNEXION",
  "ABONNEMENT_ACTIF",
  "PRESENT_LIVE",
] as const;
export type ConditionAuto = (typeof CONDITIONS)[number];
export const UNITES_ATTENTE = ["HEURES", "JOURS"] as const;
export type UniteAttente = (typeof UNITES_ATTENTE)[number];
// Attendre : 1 à 720 heures, ou 1 à 365 jours
export const BORNES_ATTENTE = { HEURES: { min: 1, max: 720 }, JOURS: { min: 1, max: 365 } } as const;
export const MAX_ETAPES = 50;
export const NOM_MAX = 80;
// Ce que désigne une condition : un tag, un groupe (facultatif pour l'abonnement : n'importe lequel), une formation, une
// offre, une leçon atelier ou une formation entière (livrable), un live ; rien pour la connexion
export type GenreCibleCondition = "etiquette" | "groupe" | "formation" | "offre" | "livrable" | "live" | "aucune";
export const CIBLE_DE_LA_CONDITION = {
  A_TAG: "etiquette",
  A_GROUPE: "groupe",
  FORMATION_TERMINEE: "formation",
  OFFRE_ACHETEE: "offre",
  PROGRESSION_MIN: "formation",
  LIVRABLE: "livrable",
  CONNEXION: "aucune",
  ABONNEMENT_ACTIF: "groupe",
  PRESENT_LIVE: "live",
} as const satisfies Record<ConditionAuto, GenreCibleCondition>;
export const CONDITIONS_CIBLE_FACULTATIVE: readonly ConditionAuto[] = ["ABONNEMENT_ACTIF"];
export const LIBELLE_TYPE_ETAPE: Record<TypeEtapeLue, string> = { ACTION: "Action", ATTENTE: "Attendre", CONDITION: "Condition", OBJECTIF: "Objectif" };
export const LIBELLE_CONDITION: Record<ConditionAuto, { titre: string; oui: string; non: string }> = {
  A_TAG: { titre: "A un tag", oui: "a le tag", non: "n’a pas le tag" },
  A_GROUPE: { titre: "A un accès actif à un groupe", oui: "a un accès actif au groupe", non: "n’a pas d’accès actif au groupe" },
  FORMATION_TERMINEE: { titre: "A terminé une formation", oui: "a terminé la formation", non: "n’a pas terminé la formation" },
  OFFRE_ACHETEE: { titre: "A acheté une offre", oui: "a acheté l’offre", non: "n’a pas acheté l’offre" },
  PROGRESSION_MIN: { titre: "A atteint une progression", oui: "a atteint ce pourcentage", non: "ne l’a pas atteint" },
  LIVRABLE: { titre: "A rendu un livrable", oui: "a rendu ce livrable", non: "ne l’a pas rendu" },
  CONNEXION: { titre: "S’est connecté", oui: "s’est connecté", non: "ne s’est pas connecté" },
  ABONNEMENT_ACTIF: { titre: "A un abonnement actif", oui: "a un abonnement actif", non: "n’a pas d’abonnement actif" },
  PRESENT_LIVE: { titre: "A assisté à un live", oui: "a assisté au live", non: "n’a pas assisté au live" },
};
export const ETATS_LIVRABLE = ["DEPOSE", "CORRIGE"] as const;
export const GENRES_CONNEXION = ["RECENTE", "JAMAIS"] as const;
export const MODES_SORTIE = ["TOUTES", "CHOISIES"] as const;
// Seuil d'une condition de progression : 1 à 100 %
export const BORNES_SEUIL_CONDITION = { min: 1, max: 100 } as const;

// Réglages enregistrés d'une étape (EtapeAutomatisation.config), lus avec indulgence : une valeur illisible est ignorée
// (l'étape devient alors incomplète plutôt que de faire échouer la lecture).
const facultatif = <T extends z.ZodType>(t: T) => t.optional().catch(undefined);
export const configEtapeSchema = z.object({
  // ACTION
  dureeJours: facultatif(z.number().int().nullable()),
  envoyerEmail: facultatif(z.boolean()),
  emailObjet: facultatif(z.string().nullable()),
  emailMessage: facultatif(z.string().nullable()),
  alerteMessage: facultatif(z.string().nullable()),
  webhookUrl: facultatif(z.string().nullable()),
  // SORTIR_AUTOMATISATIONS : toutes sauf celle-ci, ou les automatisations choisies ; NOTE_FICHE : le texte
  sortie: facultatif(z.enum(MODES_SORTIE)),
  note: facultatif(z.string().nullable()),
  // PROLONGER_ACCES (jours ajoutés) et condition CONNEXION récente (jours)
  jours: facultatif(z.number().int()),
  // ATTENTE
  quantite: facultatif(z.number().int()),
  unite: facultatif(z.enum(UNITES_ATTENTE)),
  // CONDITION (et OBJECTIF) : « n'a pas », seuil de progression, livrable déposé ou corrigé, connexion récente ou jamais
  negation: facultatif(z.boolean()),
  seuil: facultatif(z.number().int()),
  livrable: facultatif(z.enum(ETATS_LIVRABLE)),
  connexion: facultatif(z.enum(GENRES_CONNEXION)),
});
export type ConfigEtape = z.infer<typeof configEtapeSchema>;
export function lireConfig(brut: unknown): ConfigEtape {
  const r = configEtapeSchema.safeParse(brut && typeof brut === "object" ? brut : {});
  return r.success ? r.data : {};
}

// Ce qu'une étape ou un déclencheur désigne, nommé (groupe, tag, offre, formation, module, leçon, live, automatisation)
export type ReferenceAuto = { id: string; nom: string };

// Une étape telle que l'écran et le moteur la lisent (lib/automatisations.ts : `vueEtape`)
export type EtapeVue = {
  id: string;
  type: TypeEtapeLue;
  parentId: string | null;
  branche: Branche | null;
  ordre: number;
  action: ActionAuto | null;
  condition: ConditionAuto | null;
  config: ConfigEtape;
  groupes: ReferenceAuto[];
  etiquettes: ReferenceAuto[];
  formation: ReferenceAuto | null;
  offre: ReferenceAuto | null;
  lecon: ReferenceAuto | null;
  module: ReferenceAuto | null;
  live: ReferenceAuto | null;
  automatisations: ReferenceAuto[];
  webhookSecretDefini: boolean;
};
type ChampsResume = Pick<EtapeVue, "type" | "action" | "condition" | "config" | "groupes" | "etiquettes" | "formation" | "offre" | "lecon" | "module" | "live" | "automatisations">;

// Le déclencheur et l'audience d'un workflow, tels que l'écran et le moteur les lisent
export type DeclencheurVue = {
  declencheur: Declencheur | null;
  source: (ReferenceAuto & { genre: GenreSource }) | null;
  delaiJours: number | null;
  delaiHeures: number | null;
  seuil: number | null;
  audienceRestreinte: boolean;
  audienceEtiquettes: ReferenceAuto[];
  audienceGroupes: ReferenceAuto[];
  exclusionEtiquettes: ReferenceAuto[];
};

const listeNoms = (refs: ReferenceAuto[], et = "et") => {
  const g = refs.map((r) => guillemets(r.nom));
  return g.length > 1 ? `${g.slice(0, -1).join(", ")} ${et} ${g.at(-1)}` : (g[0] ?? "");
};
const nombre = (n: number, un: string, plusieurs: string) => `${n}${INSECABLE}${n > 1 ? plusieurs : un}`;
export const dureeAttente = (quantite: number, unite: UniteAttente) => (unite === "HEURES" ? nombre(quantite, "heure", "heures") : nombre(quantite, "jour", "jours"));
const pourcent = (n: number) => `${n}${FINE}%`;
// Texte d'une note sur la fiche coupé pour un résumé
const extrait = (t: string, max = 60) => {
  const net = t.replace(/\s+/g, " ").trim();
  return net.length > max ? `${net.slice(0, max - 1).trimEnd()}…` : net;
};

// « Le tag « Bienvenue » est ajouté », « 7 jours après l'arrivée dans « Bootcamp » » ; source manquante : « (à choisir) »,
// source facultative laissée vide : la phrase vaut pour toutes.
export function resumeDeclencheur(w: Pick<DeclencheurVue, "declencheur" | "source" | "delaiJours" | "delaiHeures" | "seuil">) {
  if (!w.declencheur) return "Choisissez le déclencheur";
  const s = w.source ? guillemets(w.source.nom) : "(à choisir)";
  const n = w.delaiJours ? nombre(w.delaiJours, "jour", "jours") : "N jours";
  const h = w.delaiHeures ? nombre(w.delaiHeures, "heure", "heures") : "N heures";
  const src = w.source;
  // Complément d'une source facultative : « pour « Leçon » », « dans « Formation » », rien sans source
  const de = (pourLecon: string, dansFormation: string, pourGroupe = " du groupe", pourOffre = " de l’offre", pourLive = "") => {
    if (!src) return "";
    const nom = guillemets(src.nom);
    switch (src.genre) {
      case "lecon":
        return `${pourLecon} ${nom}`;
      case "formation":
        return `${dansFormation} ${nom}`;
      case "groupe":
        return `${pourGroupe} ${nom}`;
      case "offre":
        return `${pourOffre} ${nom}`;
      case "live":
        return `${pourLive} ${nom}`;
      default:
        return ` ${nom}`;
    }
  };
  switch (w.declencheur) {
    case "TAG_AJOUTE":
      return `Le tag ${s} est ajouté`;
    case "TAG_RETIRE":
      return `Le tag ${s} est retiré`;
    case "OFFRE_ACHETEE":
      return `L’offre ${s} est achetée`;
    case "ACCES_DONNE":
      return `Le groupe d’accès ${s} est donné`;
    case "ACCES_TERMINE":
      return `L’accès au groupe ${s} se termine`;
    case "FORMATION_TERMINEE":
      return `La formation ${s} est terminée`;
    case "MODULE_TERMINE":
      return `Le module ${s} est terminé`;
    case "DELAI_APRES_ACCES":
      return `${n} après l’arrivée dans ${s}`;
    case "INACTIF":
      return `${n} sans connexion`;
    case "ACCES_EXPIRE_BIENTOT":
      return src ? `${n} avant la fin de l’accès au groupe ${guillemets(src.nom)}` : `${n} avant la fin d’un accès`;
    case "LIVRABLE_DEPOSE":
      return `Un livrable est déposé${de(" pour", " dans")}`;
    case "LIVRABLE_CORRIGE":
      return `Un livrable est corrigé${de(" pour", " dans")}`;
    case "PROGRESSION_ATTEINTE":
      return `Le membre atteint ${w.seuil ? pourcent(w.seuil) : "X %"} de la formation ${s}`;
    case "PAIEMENT_ECHOUE":
      return `Un paiement échoue${de("", "", " pour le groupe", " pour l’offre")}`;
    case "LIVE_PRESENT":
      return src?.genre === "live" ? `Le membre assiste au live ${guillemets(src.nom)}` : `Le membre assiste à un live${de("", "", " du groupe")}`;
    case "LIVE_ABSENT":
      return src?.genre === "live" ? `Le membre est noté absent au live ${guillemets(src.nom)}` : `Le membre est noté absent à un live${de("", "", " du groupe")}`;
    case "QUESTION_POSEE":
      return `Le membre pose une question${de("", " dans")}`;
    case "QUESTION_SANS_REPONSE":
      return `Une question reste ${h} sans réponse${de("", " dans")}`;
    case "QUIZ_ECHOUE": {
      const fois = w.seuil ? nombre(w.seuil, "fois", "fois") : "N fois";
      return src?.genre === "lecon" ? `Le membre échoue ${fois} au quiz ${guillemets(src.nom)}` : `Le membre échoue ${fois} à un quiz${de("", " de")}`;
    }
  }
}

// « Tous les membres », « Membres qui ont le tag « A » ou le groupe « B », sauf le tag « C » »
export function resumeAudience(w: Pick<DeclencheurVue, "audienceRestreinte" | "audienceEtiquettes" | "audienceGroupes" | "exclusionEtiquettes">) {
  const sauf = w.exclusionEtiquettes.length
    ? `, sauf ${w.exclusionEtiquettes.length > 1 ? "les tags" : "le tag"} ${listeNoms(w.exclusionEtiquettes, "ou")}`
    : "";
  if (!w.audienceRestreinte) return `Tous les membres${sauf}`;
  const qui = [
    w.audienceEtiquettes.length ? `${w.audienceEtiquettes.length > 1 ? "l’un des tags" : "le tag"} ${listeNoms(w.audienceEtiquettes, "ou")}` : "",
    w.audienceGroupes.length ? `un accès actif à ${w.audienceGroupes.length > 1 ? "l’un des groupes" : "le groupe"} ${listeNoms(w.audienceGroupes, "ou")}` : "",
  ].filter(Boolean);
  return qui.length ? `Membres qui ont ${qui.join(" ou ")}${sauf}` : "Membres à choisir";
}

// Ce que désigne une condition (null : rien de choisi, ou rien à choisir)
export function cibleCondition(e: Pick<EtapeVue, "condition" | "etiquettes" | "groupes" | "formation" | "offre" | "lecon" | "live">) {
  if (!e.condition) return null;
  switch (CIBLE_DE_LA_CONDITION[e.condition]) {
    case "etiquette":
      return e.etiquettes[0] ?? null;
    case "groupe":
      return e.groupes[0] ?? null;
    case "formation":
      return e.formation;
    case "offre":
      return e.offre;
    case "livrable":
      return e.lecon ?? e.formation;
    case "live":
      return e.live;
    case "aucune":
      return null;
  }
}

// La condition en une proposition, sans sujet : « a le tag « A » », « n'a pas fait au moins 50 % de « Make » »,
// « ne s'est jamais connecté ». Pour une condition (« Si le membre … ») et l'objectif.
export function phraseCondition(e: Pick<EtapeVue, "condition" | "config" | "etiquettes" | "groupes" | "formation" | "offre" | "lecon" | "live">) {
  if (!e.condition) return "(condition à choisir)";
  const c = e.config;
  const non = Boolean(c.negation);
  const l = LIBELLE_CONDITION[e.condition];
  const cible = cibleCondition(e);
  const nom = cible ? guillemets(cible.nom) : "(à choisir)";
  switch (e.condition) {
    case "PROGRESSION_MIN":
      return `${non ? "n’a pas fait" : "a fait"} au moins ${c.seuil ? pourcent(c.seuil) : "X %"} de la formation ${nom}`;
    case "LIVRABLE": {
      const ou = e.lecon ? ` pour ${guillemets(e.lecon.nom)}` : e.formation ? ` dans ${guillemets(e.formation.nom)}` : " (leçon ou formation à choisir)";
      if (c.livrable === "CORRIGE") return `${non ? "n’a pas de livrable corrigé" : "a un livrable corrigé"}${ou}`;
      if (c.livrable === "DEPOSE") return `${non ? "n’a pas déposé de livrable" : "a déposé un livrable"}${ou}`;
      return `${non ? "n’a pas rendu de livrable" : "a rendu un livrable"} (déposé ou corrigé, à choisir)${ou}`;
    }
    case "CONNEXION":
      if (c.connexion === "JAMAIS") return non ? "s’est déjà connecté" : "ne s’est jamais connecté";
      return `${non ? "ne s’est pas connecté" : "s’est connecté"} ces ${c.jours ? nombre(c.jours, "dernier jour", "derniers jours") : "N derniers jours"}`;
    case "ABONNEMENT_ACTIF":
      return cible ? `${l[non ? "non" : "oui"]} au groupe ${nom}` : l[non ? "non" : "oui"];
    default:
      return `${l[non ? "non" : "oui"]} ${nom}`;
  }
}

// Une étape en une phrase, pour son bloc sur la toile, le journal d'une exécution et la fiche élève
export function resumeEtape(e: ChampsResume) {
  const c = e.config;
  if (e.type === "ATTENTE") return c.quantite && c.unite ? `Attendre ${dureeAttente(c.quantite, c.unite)}` : "Attendre (durée à choisir)";
  if (e.type === "CONDITION") return e.condition ? `Si le membre ${phraseCondition(e)}` : "Condition à choisir";
  if (e.type === "OBJECTIF") return e.condition ? `Objectif${FINE}: ${phraseCondition(e)}` : "Objectif à choisir";
  if (!e.action) return "Action à choisir";
  const groupes = e.groupes.length ? listeNoms(e.groupes) : "(à choisir)";
  const tags = e.etiquettes.length ? listeNoms(e.etiquettes) : "(à choisir)";
  switch (e.action) {
    case "DONNER_GROUPES":
      return `Donner ${e.groupes.length > 1 ? "les groupes" : "le groupe"} ${groupes}${c.dureeJours ? ` pendant ${nombre(c.dureeJours, "jour", "jours")}` : ""}${c.envoyerEmail === false ? ", sans e‑mail" : ""}`;
    case "RETIRER_GROUPES":
      return `Retirer ${e.groupes.length > 1 ? "les groupes" : "le groupe"} ${groupes}`;
    case "AJOUTER_TAGS":
      return `Ajouter ${e.etiquettes.length > 1 ? "les tags" : "le tag"} ${tags}`;
    case "RETIRER_TAGS":
      return `Retirer ${e.etiquettes.length > 1 ? "les tags" : "le tag"} ${tags}`;
    case "ENVOYER_EMAIL":
      return c.emailObjet ? `Envoyer l’e‑mail ${guillemets(c.emailObjet)}` : "Envoyer un e‑mail (objet à écrire)";
    case "ALERTER":
      return "M’envoyer une alerte";
    case "APPELER_URL":
      return c.webhookUrl && URL.canParse(c.webhookUrl) ? `Appeler ${new URL(c.webhookUrl).host}` : "Appeler une URL (adresse à choisir)";
    case "SORTIR_AUTOMATISATIONS":
      if (c.sortie === "TOUTES") return "Sortir de toutes les autres automatisations";
      return e.automatisations.length ? `Sortir de ${listeNoms(e.automatisations)}` : "Sortir d’automatisations (à choisir)";
    case "PROLONGER_ACCES":
      return `Prolonger l’accès ${e.groupes.length > 1 ? "aux groupes" : "au groupe"} ${groupes} de ${c.jours ? nombre(c.jours, "jour", "jours") : "N jours"}`;
    case "NOTE_FICHE":
      return c.note?.trim() ? `Noter sur la fiche${FINE}: ${guillemets(extrait(c.note))}` : "Note sur la fiche (texte à écrire)";
    case "INSCRIRE_RAPPEL_LIVE":
      return e.groupes.length
        ? `Inscrire au rappel du prochain live ${e.groupes.length > 1 ? "des groupes" : "du groupe"} ${groupes}`
        : "Inscrire au rappel du prochain live de ses groupes";
    case "OUVRIR_MODULE":
      return e.module ? `Ouvrir le module ${guillemets(e.module.nom)}` : "Ouvrir un module (à choisir)";
  }
}

// Ce qui manque à une condition (ou à l'objectif)
function problemesCondition(e: Pick<EtapeVue, "condition" | "config" | "etiquettes" | "groupes" | "formation" | "offre" | "lecon" | "live">, objectif = false) {
  if (!e.condition) return [objectif ? "Choisissez l’objectif." : "Choisissez la condition."];
  const c = e.config;
  const p: string[] = [];
  const genre = CIBLE_DE_LA_CONDITION[e.condition];
  if (genre !== "aucune" && !CONDITIONS_CIBLE_FACULTATIVE.includes(e.condition) && !cibleCondition(e)) {
    p.push(
      {
        etiquette: "Choisissez le tag.",
        groupe: "Choisissez le groupe d’accès.",
        formation: "Choisissez la formation.",
        offre: "Choisissez l’offre.",
        livrable: "Choisissez la leçon atelier ou la formation.",
        live: "Choisissez le live.",
      }[genre],
    );
  }
  if (e.condition === "PROGRESSION_MIN" && (!c.seuil || c.seuil < BORNES_SEUIL_CONDITION.min || c.seuil > BORNES_SEUIL_CONDITION.max)) p.push("Choisissez le pourcentage (de 1 à 100).");
  if (e.condition === "LIVRABLE" && !c.livrable) p.push("Choisissez déposé ou corrigé.");
  if (e.condition === "CONNEXION") {
    if (!c.connexion) p.push("Choisissez récemment ou jamais.");
    else if (c.connexion === "RECENTE" && (!c.jours || c.jours < BORNES_JOURS.min || c.jours > BORNES_JOURS.max)) p.push(`Choisissez le nombre de jours (de ${BORNES_JOURS.min} à ${BORNES_JOURS.max}).`);
  }
  return p;
}

// Ce qui manque à une étape pour être complète (vide : complète). Lu par la toile (✓ ou « à compléter ») et par le moteur
// (une étape incomplète fait échouer l'exécution qui l'atteint, sans nouvel essai).
export function problemesEtape(e: Pick<EtapeVue, "type" | "action" | "condition" | "config" | "groupes" | "etiquettes" | "formation" | "offre" | "lecon" | "module" | "live" | "automatisations" | "webhookSecretDefini">) {
  const c = e.config;
  const p: string[] = [];
  if (e.type === "ATTENTE") {
    const b = c.unite ? BORNES_ATTENTE[c.unite] : null;
    if (!b || !c.quantite || c.quantite < b.min || c.quantite > b.max) p.push("Choisissez la durée de l’attente.");
    return p;
  }
  if (e.type === "CONDITION" || e.type === "OBJECTIF") return problemesCondition(e, e.type === "OBJECTIF");
  if (!e.action) return ["Choisissez l’action."];
  const genre = CIBLES_DE_L_ACTION[e.action];
  const facultatives = CIBLES_FACULTATIVES.includes(e.action);
  if (genre === "groupe" && !facultatives && !e.groupes.length) p.push("Choisissez au moins un groupe d’accès.");
  if (genre === "etiquette" && !e.etiquettes.length) p.push("Choisissez au moins un tag.");
  if (genre === "module" && !e.module) p.push("Choisissez le module.");
  if (e.action === "DONNER_GROUPES" && c.dureeJours != null && (c.dureeJours < 1 || c.dureeJours > DUREE_MAX_JOURS)) p.push(`Une durée de 1 à ${DUREE_MAX_JOURS} jours.`);
  if (e.action === "ENVOYER_EMAIL") {
    if (!c.emailObjet?.trim()) p.push("Écrivez l’objet de l’e‑mail.");
    if (!c.emailMessage?.trim()) p.push("Écrivez le message.");
  }
  if (e.action === "APPELER_URL") {
    if (!c.webhookUrl || !urlWebhookSchema.safeParse(c.webhookUrl).success) p.push("Indiquez l’adresse à appeler.");
    else if (!e.webhookSecretDefini) p.push("Le secret de signature manque : enregistrez l’étape.");
  }
  if (e.action === "SORTIR_AUTOMATISATIONS") {
    if (!c.sortie) p.push("Choisissez de quelles automatisations sortir.");
    else if (c.sortie === "CHOISIES" && !e.automatisations.length) p.push("Choisissez au moins une automatisation.");
  }
  if (e.action === "PROLONGER_ACCES" && (!c.jours || c.jours < BORNES_JOURS.min || c.jours > BORNES_JOURS.max)) p.push(`Choisissez le nombre de jours (de ${BORNES_JOURS.min} à ${BORNES_JOURS.max}).`);
  if (e.action === "NOTE_FICHE" && !c.note?.trim()) p.push("Écrivez la note.");
  return p;
}

// Ce qui manque au déclencheur et à l'audience (vide : complets)
export function problemesDeclencheur(w: DeclencheurVue) {
  const p: string[] = [];
  if (!w.declencheur) return ["Choisissez le déclencheur."];
  if (GENRES_SOURCE[w.declencheur].length && !sourceFacultative(w.declencheur) && !w.source) p.push("Choisissez la source du déclencheur.");
  if (delaiEnJours(w.declencheur)) {
    const { min, max } = BORNES_DELAI[w.declencheur];
    if (!w.delaiJours || w.delaiJours < min || w.delaiJours > max) p.push(`Choisissez le nombre de jours (de ${min} à ${max}).`);
  }
  if (delaiEnHeures(w.declencheur) && (!w.delaiHeures || w.delaiHeures < BORNES_DELAI_HEURES.min || w.delaiHeures > BORNES_DELAI_HEURES.max)) {
    p.push(`Choisissez le nombre d’heures (de ${BORNES_DELAI_HEURES.min} à ${BORNES_DELAI_HEURES.max}).`);
  }
  if (aSeuil(w.declencheur)) {
    const { min, max } = BORNES_SEUIL[w.declencheur];
    if (!w.seuil || w.seuil < min || w.seuil > max) p.push(w.declencheur === "QUIZ_ECHOUE" ? `Choisissez le nombre d’essais (de ${min} à ${max}).` : `Choisissez le pourcentage (de ${min} à ${max}).`);
  }
  if (w.audienceRestreinte && !w.audienceEtiquettes.length && !w.audienceGroupes.length) p.push("Choisissez les tags ou les groupes de l’audience.");
  return p;
}

// Pourquoi un workflow ne peut pas être activé (vide : il peut l'être). L'objectif est facultatif ; choisi, il doit être
// complet.
export function problemesWorkflow(w: DeclencheurVue & { etapes: EtapeVue[]; objectif?: EtapeVue | null }) {
  const p = problemesDeclencheur(w);
  if (!w.etapes.some((e) => e.type === "ACTION")) p.push("Ajoutez au moins une action.");
  const incompletes = w.etapes.filter((e) => problemesEtape(e).length).length;
  if (incompletes) p.push(`${incompletes > 1 ? `${incompletes} étapes sont` : "Une étape est"} à compléter.`);
  if (w.objectif && problemesEtape(w.objectif).length) p.push("L’objectif est à compléter.");
  return p;
}

// ---------- Saisies de l'éditeur (actions de /admin/automatisations/<id>) ----------

const ids = z
  .array(id)
  .max(MAX_CIBLES, `${MAX_CIBLES} au plus.`)
  .default([])
  .transform((l) => [...new Set(l)]);
const nomSchema = z
  .string()
  .trim()
  .max(NOM_MAX, `${NOM_MAX} caractères au plus.`)
  .nullish()
  .transform((n) => n || null);
const entierFacultatif = (message: string) =>
  z
    .number({ error: message })
    .int(message)
    .nullish()
    .transform((d) => d ?? null);
const idFacultatif = z
  .string()
  .max(40)
  .nullish()
  .transform((s) => s || null);

export const renommerAutomatisationSchema = z.object({ id, nom: nomSchema });

// Toile (React Flow) : blocs déplacés à la main, en décalages par rapport à la disposition automatique, par identifiant
// d'étape (« declencheur » pour le déclencheur). Bornés pour qu'un bloc ne parte pas hors de portée ; 400 blocs au plus.
const DECALAGE_MAX = 20_000;
const decalageSchema = z.object({
  dx: z.number().int().min(-DECALAGE_MAX).max(DECALAGE_MAX),
  dy: z.number().int().min(-DECALAGE_MAX).max(DECALAGE_MAX),
});
export const dispositionSchema = z
  .record(id, decalageSchema)
  .refine((d) => Object.keys(d).length <= 400, "Trop de blocs déplacés.");
export type Disposition = z.infer<typeof dispositionSchema>;
export const enregistrerDispositionSchema = z.object({ id, decalages: dispositionSchema });
export type EnregistrerDispositionInput = z.input<typeof enregistrerDispositionSchema>;

// « Nouvelle automatisation » : le nom d'abord (une fenêtre), pour qu'un clic de travers ne laisse pas de brouillon sans nom.
export const creerAutomatisationSchema = z.object({
  nom: z.string().trim().min(1, "Donnez un nom à l’automatisation.").max(NOM_MAX, `${NOM_MAX} caractères au plus.`),
});
export type CreerAutomatisationInput = z.input<typeof creerAutomatisationSchema>;

// Filtre de l'onglet « Exécutions » : toutes, en cours (une étape se fait, ou attente et nouvel essai), terminées, échecs,
// arrêtées.
export const FILTRES_EXECUTIONS = ["toutes", "en-cours", "terminees", "echecs", "arretees"] as const;
export type FiltreExecutions = (typeof FILTRES_EXECUTIONS)[number];
export const executionsSchema = z.object({
  id,
  page: z.number().int().min(1).max(100_000).catch(1).default(1),
  statut: z.enum(FILTRES_EXECUTIONS).catch("toutes").default("toutes"),
});

export const GENRES_SOURCE_SAISIS = ["etiquette", "offre", "groupe", "formation", "module", "lecon", "live"] as const satisfies readonly GenreSource[];

// Bloc « Déclencheur » : ce qui lance le workflow, sa source (et son genre quand il y en a plusieurs possibles), son
// délai, son seuil, et l'audience
export const declencheurSchema = z
  .object({
    id,
    declencheur: z.enum(DECLENCHEURS, { error: "Choisissez le déclencheur." }),
    sourceId: idFacultatif,
    sourceGenre: z.enum(GENRES_SOURCE_SAISIS).nullish().transform((g) => g ?? null),
    delaiJours: entierFacultatif("Indiquez un nombre entier de jours."),
    delaiHeures: entierFacultatif("Indiquez un nombre entier d’heures."),
    seuil: entierFacultatif("Indiquez un nombre entier."),
    audienceRestreinte: z.boolean().default(false),
    audienceEtiquettes: ids,
    audienceGroupes: ids,
    exclusionEtiquettes: ids,
  })
  .superRefine((v, ctx) => {
    const genres = GENRES_SOURCE[v.declencheur];
    if (genres.length && !sourceFacultative(v.declencheur) && !v.sourceId) ctx.addIssue({ code: "custom", path: ["sourceId"], message: "Choisissez la source du déclencheur." });
    if (v.sourceId && genres.length > 1 && (!v.sourceGenre || !genres.includes(v.sourceGenre))) {
      ctx.addIssue({ code: "custom", path: ["sourceId"], message: "Choisissez à nouveau la source du déclencheur." });
    }
    if (delaiEnJours(v.declencheur)) {
      const { min, max } = BORNES_DELAI[v.declencheur];
      if (v.delaiJours === null || v.delaiJours < min || v.delaiJours > max) ctx.addIssue({ code: "custom", path: ["delaiJours"], message: `De ${min} à ${max} jours.` });
    }
    if (delaiEnHeures(v.declencheur) && (v.delaiHeures === null || v.delaiHeures < BORNES_DELAI_HEURES.min || v.delaiHeures > BORNES_DELAI_HEURES.max)) {
      ctx.addIssue({ code: "custom", path: ["delaiHeures"], message: `De ${BORNES_DELAI_HEURES.min} à ${BORNES_DELAI_HEURES.max} heures.` });
    }
    if (aSeuil(v.declencheur)) {
      const { min, max } = BORNES_SEUIL[v.declencheur];
      if (v.seuil === null || v.seuil < min || v.seuil > max) ctx.addIssue({ code: "custom", path: ["seuil"], message: v.declencheur === "QUIZ_ECHOUE" ? `De ${min} à ${max} essais.` : `De ${min} à ${max}${FINE}%.` });
    }
    if (v.audienceRestreinte && !v.audienceEtiquettes.length && !v.audienceGroupes.length) {
      ctx.addIssue({ code: "custom", path: ["audienceEtiquettes"], message: "Choisissez au moins un tag ou un groupe d’accès." });
    }
    if (v.audienceRestreinte && v.exclusionEtiquettes.some((e) => v.audienceEtiquettes.includes(e))) {
      ctx.addIssue({ code: "custom", path: ["exclusionEtiquettes"], message: "Un tag ne peut pas être à la fois visé et exclu." });
    }
  });
export type DeclencheurInput = z.input<typeof declencheurSchema>;

// Nouvelle étape : dans la suite (parent, branche), à la position donnée (0 = en tête)
export const ajouterEtapeSchema = z.object({
  automatisationId: id,
  parentId: id.nullable(),
  branche: z.enum(BRANCHES).nullable(),
  position: z.number().int().min(0).max(MAX_ETAPES),
  type: z.enum(TYPES_ETAPE),
});
export type AjouterEtapeInput = z.input<typeof ajouterEtapeSchema>;

const joursSchema = z
  .number({ error: "Indiquez un nombre de jours." })
  .int("Un nombre entier de jours.")
  .min(BORNES_JOURS.min, "Un jour au moins.")
  .max(BORNES_JOURS.max, `${BORNES_JOURS.max} jours au plus.`)
  .nullish()
  .transform((d) => d ?? null);

// Réglages d'une étape, selon son type (enregistrés tels quels : une étape peut rester incomplète, le bloc le dit)
const etapeActionSchema = z.object({
  id,
  type: z.literal("ACTION"),
  action: z.enum(ACTIONS, { error: "Choisissez l’action." }),
  // Groupes, tags, automatisations dont sortir, ou le module à ouvrir (un seul)
  cibles: ids,
  dureeJours: z
    .number({ error: "Indiquez un nombre de jours, ou laissez vide pour un accès à vie." })
    .int("Un nombre entier de jours.")
    .min(1, "Un jour au moins.")
    .max(DUREE_MAX_JOURS, `${DUREE_MAX_JOURS} jours au plus.`)
    .nullish()
    .transform((d) => d ?? null),
  envoyerEmail: z.boolean().default(true),
  emailObjet: texteFacultatif(OBJET_MAX),
  emailMessage: texteFacultatif(MESSAGE_MAX),
  alerteMessage: texteFacultatif(ALERTE_MAX),
  webhookUrl: z
    .string()
    .nullish()
    .transform((u) => u?.trim() || null)
    .superRefine((u, ctx) => {
      if (!u) return;
      const r = urlWebhookSchema.safeParse(u);
      if (!r.success) ctx.addIssue({ code: "custom", message: r.error.issues[0]?.message ?? "Adresse invalide." });
    }),
  sortie: z.enum(MODES_SORTIE).nullish().transform((m) => m ?? null),
  jours: joursSchema,
  note: texteFacultatif(NOTE_MAX),
});
const etapeAttenteSchema = z
  .object({
    id,
    type: z.literal("ATTENTE"),
    quantite: z.number({ error: "Indiquez une durée." }).int("Un nombre entier."),
    unite: z.enum(UNITES_ATTENTE, { error: "Choisissez heures ou jours." }),
  })
  .superRefine((v, ctx) => {
    const { min, max } = BORNES_ATTENTE[v.unite];
    if (v.quantite < min || v.quantite > max) ctx.addIssue({ code: "custom", path: ["quantite"], message: `De ${min} à ${max} ${v.unite === "HEURES" ? "heures" : "jours"}.` });
  });
// Réglages d'une condition, partagés par l'étape « si / sinon » et l'objectif. Vide (seul le type de condition est
// choisi) : l'étape reste enregistrée, « à compléter ».
const champsCondition = {
  condition: z.enum(CONDITIONS, { error: "Choisissez la condition." }),
  negation: z.boolean().default(false),
  cibleId: idFacultatif,
  // Livrable : la cible est une leçon atelier ou une formation entière
  cibleGenre: z.enum(["lecon", "formation"]).nullish().transform((g) => g ?? null),
  seuil: z
    .number({ error: "Indiquez un pourcentage." })
    .int("Un nombre entier.")
    .min(BORNES_SEUIL_CONDITION.min, `De ${BORNES_SEUIL_CONDITION.min} à ${BORNES_SEUIL_CONDITION.max}${FINE}%.`)
    .max(BORNES_SEUIL_CONDITION.max, `De ${BORNES_SEUIL_CONDITION.min} à ${BORNES_SEUIL_CONDITION.max}${FINE}%.`)
    .nullish()
    .transform((d) => d ?? null),
  livrable: z.enum(ETATS_LIVRABLE).nullish().transform((l) => l ?? null),
  connexion: z.enum(GENRES_CONNEXION).nullish().transform((l) => l ?? null),
  jours: joursSchema,
};
const etapeConditionSchema = z.object({ id, type: z.literal("CONDITION"), ...champsCondition });
export const modifierEtapeSchema = z.discriminatedUnion("type", [etapeActionSchema, etapeAttenteSchema, etapeConditionSchema]);
export type ModifierEtapeInput = z.input<typeof modifierEtapeSchema>;
export type EtapeValidee = z.output<typeof modifierEtapeSchema>;

// Objectif de l'automatisation (panneau du déclencheur) : une condition ; `actif` faux le retire.
export const objectifSchema = z.discriminatedUnion("actif", [
  z.object({ automatisationId: id, actif: z.literal(false) }),
  z.object({ automatisationId: id, actif: z.literal(true), ...champsCondition }),
]);
export type ObjectifInput = z.input<typeof objectifSchema>;
export type ObjectifValide = z.output<typeof objectifSchema>;
export type ReglagesCondition = Pick<z.output<typeof etapeConditionSchema>, keyof typeof champsCondition>;

export const etapeIdSchema = z.object({ id });
