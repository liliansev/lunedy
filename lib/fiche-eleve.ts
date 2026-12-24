import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { type DerniereActivite, formationSuivie, statutAcces } from "@/lib/eleves";
import { LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { partiesParis } from "@/lib/heure-paris";
import { dateInsecable, FINE, guillemets, INSECABLE } from "@/lib/typographie";
import { ACTIONS, DECLENCHEURS, LIBELLE_DECLENCHEUR } from "@/lib/validations/automatisations";
import { slugifier } from "@/lib/validations/formation";
import { appareilDe, incidentVideoSchema, TYPE_INCIDENT_VIDEO } from "@/lib/validations/incident-video";

// Fiche élève (maquette v5, « Fiche élève ») : où en est l'élève, quels accès il a, ce qu'il a fait récemment.

const detailsLecon = z.object({ leconId: z.string() }).loose();
// Échec de lecture d'une vidéo, dit par le lecteur (app/api/video/[leconId]/incident) : la leçon, le lecteur, la cause.
const detailsIncidentVideo = incidentVideoSchema.extend({ leconId: z.string(), navigateur: z.string().optional() }).loose();
const detailsQuiz = z.object({ leconId: z.string(), score: z.number(), total: z.number(), reussi: z.boolean() });
const detailsCommentaire = z.object({ leconId: z.string(), reponse: z.boolean().optional() });
const detailsAcces = z.object({ tag: z.string(), origine: z.string().optional(), par: z.string().optional() }).loose();
// Message de fin abandonné après 5 essais (lib/fin.ts) : titre du module ou de la formation au moment de l'abandon.
const detailsFinNonEnvoyee = z.object({ portee: z.enum(["module", "formation"]), titre: z.string() }).loose();
// Décision de l'équipe sur un sujet de projet (bootcamp, lib/bootcamp-admin.ts) : nom du tag au moment de la décision.
const detailsSujet = z.object({ tag: z.string() }).loose();
// E-mail d'accès qui n'est pas parti (lib/acces.ts) : le tag (API d'accès) ou l'offre (achat, participant ajouté).
const detailsEmailNonEnvoye = z.object({ tag: z.string().optional(), offre: z.string().optional(), raison: z.string().optional() }).loose();
// Achat au-delà des places de l'offre (lib/offres.ts, signalerSurreservation).
const detailsSurreservation = z.object({ offre: z.string(), inscrits: z.number(), places: z.number() }).loose();
// Date d'arrêt d'un paiement en plusieurs fois non posée chez Stripe (lib/lab.ts) : le tag de l'accès, l'offre.
const detailsEcheances = z.object({ tag: z.string(), offre: z.string().nullish() }).loose();
// Paiement différé (prélèvement) en attente, d'un élève connecté (lib/offres.ts, noterPaiementDiffere).
const detailsPaiementDiffere = z.object({ offre: z.string() }).loose();
// Attestation éditée par l'élève (lib/attestations) : son type, la formation et le numéro imprimé.
const detailsAttestation = z.object({ type: z.enum(["INSCRIPTION", "FIN"]), formation: z.string(), code: z.string() }).loose();
// Adresse de connexion changée par l'équipe (app/(admin)/admin/actions.ts, modifierEleve) : l'ancienne et la nouvelle.
const detailsAdresseModifiee = z.object({ avant: z.string(), apres: z.string() }).loose();
const detailsEmailEquipe = z.object({ objet: z.string(), par: z.string().optional() }).loose();
// Tag (étiquette) posé ou retiré par l'admin ou l'API d'accès (lib/etiquettes.ts) : son nom, la source de la pose, qui.
const detailsEtiquette = z.object({ tag: z.string(), source: z.string().optional(), par: z.string().optional(), cree: z.boolean().optional() }).loose();
// Automatisation appliquée, arrêtée ou en échec (lib/automatisations.ts) : son nom, son déclencheur et sa source, son
// action et ce qu'elle a changé (`faits`), la raison d'un arrêt, l'erreur d'un échec.
const detailsAutomatisation = z
  .object({
    nom: z.string().nullish(),
    declencheur: z.enum(DECLENCHEURS),
    source: z.string(),
    // Absente pour un échec de tout l'événement (avant ses automatisations)
    action: z.enum(ACTIONS).optional(),
    faits: z.array(z.string()).optional(),
    dureeJours: z.number().nullish(),
    emailEnvoye: z.boolean().optional(),
    // E-mail d'accès (DONNER_GROUPES) ou écrit par l'équipe (ENVOYER_EMAIL)
    email: z.enum(["envoye", "quota", "erreur", "aucun", "coupe", "invalide", "silencieux"]).optional(),
    objet: z.string().nullish(),
    // Alerte mise en file (ALERTER), réponse de l'URL (APPELER_URL)
    alerte: z.string().optional(),
    code: z.number().nullish(),
    dureeMs: z.number().optional(),
    tagAbsent: z.boolean().optional(),
    tagRepose: z.boolean().optional(),
    raison: z.enum(["boucle", "profondeur", "quota", "etape_supprimee", "aucune_etape", "aucune_action", "sortie"]).optional(),
    // Extension du 2026-11-02 : sortie demandée par une autre automatisation (`par`), automatisations quittées
    // (`sorties`), accès prolongés (`groupes` : groupe, issue, fin), note écrite, rappel de live, module ouvert, objectif
    par: z.string().optional(),
    sorties: z.array(z.string()).optional(),
    aucune: z.boolean().optional(),
    jours: z.number().optional(),
    groupes: z.array(z.object({ groupe: z.string(), issue: z.string(), fin: z.string().optional() }).loose()).optional(),
    note: z.string().optional(),
    deja: z.boolean().optional(),
    issue: z.string().optional(),
    live: z.string().optional(),
    module: z.string().optional(),
    objectif: z.string().optional(),
    avant: z.string().optional(),
    // Étape d'un workflow (2026-11-02), en une phrase ; attente (durée) ; condition (oui ou non)
    etape: z.string().nullish(),
    duree: z.string().optional(),
    resultat: z.boolean().optional(),
    erreur: z.string().optional(),
    // Échec : essai en cours (sur `essaisMax`), dernier essai ou erreur définitive (abandon)
    essai: z.number().optional(),
    essaisMax: z.number().optional(),
    dernier: z.boolean().optional(),
    definitive: z.boolean().optional(),
    // Report : e-mail retenu par le quota du jour, reprise après minuit UTC
    reprise: z.string().optional(),
  })
  .loose();

// « « A » », « « A » et « B » », « « A », « B » et « C » »
const listeNoms = (noms: string[]) => {
  const g = noms.map(guillemets);
  return g.length > 1 ? `${g.slice(0, -1).join(", ")} et ${g.at(-1)}` : (g[0] ?? "");
};
const QUAND: Record<z.infer<typeof detailsAutomatisation>["declencheur"], (source: string) => string> = {
  TAG_AJOUTE: (s) => `tag ${guillemets(s)} ajouté`,
  TAG_RETIRE: (s) => `tag ${guillemets(s)} retiré`,
  OFFRE_ACHETEE: (s) => `achat de ${guillemets(s)}`,
  ACCES_DONNE: (s) => `accès au groupe ${guillemets(s)} donné`,
  ACCES_TERMINE: (s) => `accès au groupe ${guillemets(s)} terminé`,
  FORMATION_TERMINEE: (s) => `formation ${guillemets(s)} terminée`,
  MODULE_TERMINE: (s) => `module ${guillemets(s)} terminé`,
  DELAI_APRES_ACCES: (s) => `délai écoulé depuis l’arrivée dans ${guillemets(s)}`,
  INACTIF: (s) => `${s} sans connexion`,
  ACCES_EXPIRE_BIENTOT: (s) => `accès au groupe ${guillemets(s)} bientôt terminé`,
  LIVRABLE_DEPOSE: (s) => `livrable déposé pour ${guillemets(s)}`,
  LIVRABLE_CORRIGE: (s) => `livrable corrigé pour ${guillemets(s)}`,
  PROGRESSION_ATTEINTE: (s) => `seuil de progression atteint dans ${guillemets(s)}`,
  PAIEMENT_ECHOUE: (s) => `paiement échoué pour ${guillemets(s)}`,
  LIVE_PRESENT: (s) => `présence au live ${guillemets(s)}`,
  LIVE_ABSENT: (s) => `absence au live ${guillemets(s)}`,
  QUESTION_POSEE: (s) => `question posée sous ${guillemets(s)}`,
  QUESTION_SANS_REPONSE: (s) => `question restée sans réponse sous ${guillemets(s)}`,
  QUIZ_ECHOUE: (s) => `quiz ${guillemets(s)} échoué`,
};
const JOUR_FIN = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
// Issue d'un accès à prolonger (PROLONGER_ACCES)
const PROLONGATION: Record<string, (groupe: string, fin?: string) => string> = {
  prolonge: (g, fin) => `accès ${guillemets(g)} prolongé${fin ? ` jusqu’au ${dateInsecable(JOUR_FIN.format(new Date(fin)))}` : ""}`,
  a_vie: (g) => `accès ${guillemets(g)} laissé tel quel, déjà à vie`,
  abonnement: (g) => `accès ${guillemets(g)} laissé tel quel, payé par un abonnement Stripe qui fixe sa fin`,
  aucun_acces: (g) => `rien à prolonger pour ${guillemets(g)}, aucun accès actif`,
};
const EMAIL_EQUIPE: Record<string, string> = {
  envoye: "envoyé",
  quota: "retenu, quota du jour des e-mails atteint",
  coupe: "pas envoyé, le membre a coupé ces e-mails",
  invalide: "pas envoyé, adresse sans envoi (.invalid)",
  silencieux: "pas envoyé, opération sans e-mail",
};
// Ce qu'a fait une automatisation appliquée ; rien de changé (déjà en place) : le dire.
function effetAutomatisation(d: z.infer<typeof detailsAutomatisation>) {
  const faits = d.faits ?? [];
  const n = faits.length;
  const s = n > 1 ? "s" : "";
  const email =
    d.email === "quota"
      ? ", e-mail d’accès retenu (quota du jour atteint)"
      : d.email === "erreur"
        ? ", e-mail d’accès non envoyé"
        : d.email === "invalide"
          ? ", pas d’e-mail d’accès (adresse sans envoi)"
          : d.emailEnvoye
            ? ", e-mail d’accès envoyé"
            : "";
  switch (d.action) {
    case undefined:
      return "";
    case "DONNER_GROUPES":
      if (d.tagAbsent) return "rien donné, le tag a été retiré entre-temps";
      if (!n) return "groupes d’accès déjà ouverts";
      return `groupe${s} d’accès ${listeNoms(faits)} donné${s}${d.dureeJours ? ` pour ${d.dureeJours} jour${d.dureeJours > 1 ? "s" : ""}` : ""}${email}`;
    case "RETIRER_GROUPES":
      if (d.tagRepose) return "rien retiré, le tag a été reposé entre-temps";
      return n ? `groupe${s} d’accès ${listeNoms(faits)} retiré${s}` : "aucun accès donné par ce tag à retirer";
    case "AJOUTER_TAGS":
      return n ? `tag${s} ${listeNoms(faits)} ajouté${s}` : "tags déjà posés";
    case "RETIRER_TAGS":
      return n ? `tag${s} ${listeNoms(faits)} retiré${s}` : "tags déjà absents";
    case "ENVOYER_EMAIL":
      return `e-mail${d.objet ? ` ${guillemets(d.objet)}` : ""} ${EMAIL_EQUIPE[d.email ?? ""] ?? "traité"}`;
    case "ALERTER":
      return "alerte mise en file pour l’équipe (envoi regroupé dans la minute)";
    case "APPELER_URL":
      return `URL appelée, réponse ${d.code ?? "?"}${d.dureeMs !== undefined ? ` en ${d.dureeMs}${INSECABLE}ms` : ""}`;
    case "SORTIR_AUTOMATISATIONS": {
      const sorties = d.sorties ?? [];
      return sorties.length
        ? `membre sorti de ${sorties.map((x) => (x.startsWith("«") ? x : guillemets(x))).join(", ")}`
        : "aucune automatisation en cours à quitter";
    }
    case "PROLONGER_ACCES": {
      const groupes = d.groupes ?? [];
      return groupes.length ? groupes.map((g) => (PROLONGATION[g.issue] ?? PROLONGATION.aucun_acces!)(g.groupe, g.fin)).join(", ") : "aucun groupe à prolonger";
    }
    case "NOTE_FICHE":
      return d.deja
        ? "note déjà écrite sur la fiche"
        : `note écrite sur la fiche${d.note ? `${FINE}: ${guillemets(d.note.length > 80 ? `${d.note.slice(0, 79)}…` : d.note)}` : ""}`;
    case "INSCRIRE_RAPPEL_LIVE":
      return d.issue === "inscrit"
        ? `inscrit au rappel du live ${guillemets(d.live ?? "")}`
        : d.issue === "deja"
          ? `déjà inscrit au rappel du live ${guillemets(d.live ?? "")}`
          : d.issue === "refuse"
            ? `rappel du live ${guillemets(d.live ?? "")} refusé${d.erreur ? ` (${d.erreur.replace(/\.$/, "")})` : ""}`
            : "aucun live à venir pour ses groupes, pas de rappel";
    case "OUVRIR_MODULE":
      return d.issue === "deja_ouvert"
        ? `module ${guillemets(d.module ?? "")} déjà ouvert pour ce membre`
        : d.issue === "sans_delai"
          ? `module ${guillemets(d.module ?? "")} ouvert pour ce membre (il n’avait pas d’ouverture différée)`
          : `module ${guillemets(d.module ?? "")} ouvert pour ce membre`;
  }
}

// `document` : une attestation éditée (2026-12-16 ; rangée avant sous `acces`, elle portait une clé).
export type GenreActivite = "lecon" | "quiz" | "commentaire" | "atelier" | "acces" | "document" | "tag" | "automatisation" | "email";
// `nombre` : événements identiques regroupés (même geste sur la même leçon à moins de 10 min d'écart) ; `date` : le plus récent.
export type EvenementActivite = { id: string; date: string; genre: GenreActivite; texte: string; systeme: boolean; nombre: number };

const ORIGINE: Record<string, string> = {
  ACHAT: "par un achat",
  IMPORT_CIRCLE: "par l’import Circle",
  MANUEL: "à la main",
  AUTOMATISATION: "par une automatisation",
};
const TYPES_AFFICHES = [
  "lecon.terminee",
  TYPE_INCIDENT_VIDEO,
  "quiz.tente",
  "commentaire.publie",
  "atelier.depose",
  "atelier.corrige",
  "acces.ouvert",
  "acces.prolonge",
  "acces.retire",
  "acces.retabli",
  "acces.abonnement",
  "acces.solde",
  "acces.solde_refuse",
  "acces.fin_programmee",
  "acces.email_non_envoye",
  "acces.email_renvoye",
  "invitation.renvoyee",
  "invitation.relancee",
  "achat.paiement_differe",
  "compte.google_relie",
  "eleve.adresse_modifiee",
  "email.equipe",
  "attestation.emise",
  "offre.surreservation",
  "echeances.non_planifiees",
  "fin.non_envoyee",
  "sujet.valide",
  "sujet.a_revoir",
  "etiquette.ajoutee",
  "etiquette.retiree",
  "automatisation.appliquee",
  "automatisation.arretee",
  "automatisation.echec",
  "automatisation.reportee",
  "automatisation.alerte_envoyee",
  "automatisation.attente",
  "automatisation.condition",
  "automatisation.objectif",
];
// Au-delà, la fiche propose « Voir plus » ; la lecture s'arrête à ce nombre d'événements bruts.
const EVENEMENTS_LUS = 80;
const ECART_REGROUPEMENT = 10 * 60_000;

// Reprise d'un e-mail retenu par le quota : minuit UTC, dit à l'heure de Paris (« il partira le 2 nov. vers 01:00 »).
const JOUR_REPRISE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const HEURE_REPRISE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
// Reprise d'une attente : « 3 nov. vers 14:20 », heure de Paris
function repriseLe(brut: string) {
  const d = new Date(brut);
  return Number.isNaN(d.getTime()) ? brut : `${JOUR_REPRISE.format(d)} vers ${HEURE_REPRISE.format(d)}`;
}
function repriseEmail(brut: string | undefined) {
  const reprise = brut ? new Date(brut) : null;
  if (!reprise || Number.isNaN(reprise.getTime())) return "il partira après minuit (heure UTC)";
  return `il partira le ${JOUR_REPRISE.format(reprise)} vers ${HEURE_REPRISE.format(reprise)}`;
}

// Un événement brut, avant regroupement : `cle` dit ce qui se répète, `texte` s'accorde au nombre.
type Brut = { id: string; date: Date; genre: GenreActivite; systeme: boolean; cle: string; texte: (nombre: number) => string };

export async function ficheEleve(id: string) {
  const maintenant = new Date();
  const eleve = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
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
    },
  });
  if (!eleve) return null;

  const [derniereSession, derniereProgression, derniereVisite, questions, activites, formations, executions] = await Promise.all([
    prisma.session.findFirst({ where: { userId: id }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
    prisma.progression.findFirst({ where: { userId: id }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
    prisma.visiteJour.findFirst({ where: { userId: id }, orderBy: { jour: "desc" }, select: { jour: true } }),
    prisma.commentaire.count({ where: { userId: id, parentId: null, supprimeLe: null } }),
    // Seuls les types affichés : les notifications et renouvellements ne doivent pas évincer le reste.
    prisma.activite.findMany({
      where: { userId: id, type: { in: TYPES_AFFICHES } },
      orderBy: { createdAt: "desc" },
      take: EVENEMENTS_LUS,
      select: { id: true, type: true, details: true, createdAt: true },
    }),
    // Formations ouvertes par un accès (même terminé) ou déjà commencées
    prisma.formation.findMany({
      where: {
        OR: [{ tags: { some: { acces: { some: { userId: id } } } } }, { modules: { some: { lecons: { some: { progressions: { some: { userId: id } } } } } } }],
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        slug: true,
        titre: true,
        statut: true,
        modules: {
          where: { lecons: { some: { statut: "PUBLIEE" } } },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            titre: true,
            optionnel: true,
            lecons: {
              where: { statut: "PUBLIEE", type: { not: "JALON" } },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: { id: true, progressions: { where: { userId: id }, select: { statut: true, updatedAt: true } } },
            },
          },
        },
      },
    }),
    // Workflows en cours pour l'élève (attente, nouvel essai prévu, exécution en train d'avancer)
    prisma.executionAutomatisation.findMany({
      where: { userId: id, statut: { in: ["EN_COURS", "EN_ATTENTE"] } },
      orderBy: { reprendreLe: "asc" },
      take: 20,
      select: {
        id: true,
        statut: true,
        etapeResume: true,
        attenteJusquA: true,
        reprendreLe: true,
        essais: true,
        derniereErreur: true,
        automatisation: { select: { id: true, nom: true, declencheur: true } },
      },
    }),
  ]);

  // Titres des leçons citées dans l'activité, lus en une fois
  const leconIds = new Set<string>();
  for (const a of activites) {
    const lu = detailsLecon.safeParse(a.details);
    if (lu.success) leconIds.add(lu.data.leconId);
  }
  const titres = new Map(
    (await prisma.lecon.findMany({ where: { id: { in: [...leconIds] } }, select: { id: true, titre: true } })).map((l) => [l.id, l.titre]),
  );
  const titre = (leconId: string) => guillemets(titres.get(leconId) ?? "leçon supprimée");

  const bruts = activites.flatMap((a): Brut[] => {
    const base = { id: a.id, date: a.createdAt };
    switch (a.type) {
      case "lecon.terminee": {
        const d = detailsLecon.safeParse(a.details);
        return d.success
          ? [{ ...base, genre: "lecon", systeme: false, cle: `lecon:${d.data.leconId}`, texte: () => `A terminé ${titre(d.data.leconId)}` }]
          : [];
      }
      case TYPE_INCIDENT_VIDEO: {
        const d = detailsIncidentVideo.safeParse(a.details);
        if (!d.success) return [];
        const { leconId, moteur, issue, cause, code, hote, navigateur } = d.data;
        const lecteur = moteur === "natif" ? "lecteur du navigateur" : "lecteur hls.js";
        const detail = [cause, code === undefined ? null : `code ${code}`, hote ?? null].filter(Boolean).join(", ");
        const ou = navigateur ? ` sur ${appareilDe(navigateur)}` : "";
        const texte =
          issue === "abandon"
            ? `Vidéo de ${titre(leconId)} non chargée${ou} (${lecteur}${FINE}: ${detail})`
            : `Vidéo de ${titre(leconId)}${FINE}: ${lecteur} en échec${ou}, l’autre lecteur a pris la suite (${detail})`;
        return [{ ...base, genre: "lecon", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "quiz.tente": {
        const d = detailsQuiz.safeParse(a.details);
        if (!d.success) return [];
        const { leconId, reussi, score, total } = d.data;
        // Le plus récent du groupe parle : son score, réussi ou non.
        const texte = (n: number) =>
          n > 1
            ? reussi
              ? `A réussi le quiz ${titre(leconId)} en ${n} essais, ${score} sur ${total}`
              : `A tenté ${n} fois le quiz ${titre(leconId)}, ${score} sur ${total}`
            : `${reussi ? "A réussi" : "A tenté"} le quiz ${titre(leconId)}, ${score} sur ${total}`;
        return [{ ...base, genre: "quiz", systeme: false, cle: `quiz:${leconId}`, texte }];
      }
      case "atelier.depose":
      case "atelier.corrige": {
        const d = detailsLecon.safeParse(a.details);
        if (!d.success) return [];
        const { leconId } = d.data;
        const depot = a.type === "atelier.depose";
        const texte = depot
          ? (n: number) => (n > 1 ? `A déposé ${n} fois son livrable pour ${titre(leconId)}` : `A déposé son livrable pour ${titre(leconId)}`)
          : (n: number) => (n > 1 ? `A reçu ${n} retours sur ${titre(leconId)}` : `A reçu un retour sur ${titre(leconId)}`);
        return [{ ...base, genre: "atelier", systeme: !depot, cle: `${a.type}:${leconId}`, texte }];
      }
      case "commentaire.publie": {
        const d = detailsCommentaire.safeParse(a.details);
        if (!d.success) return [];
        const { leconId, reponse } = d.data;
        const texte = reponse
          ? (n: number) => (n > 1 ? `A répondu ${n} fois sous ${titre(leconId)}` : `A répondu sous ${titre(leconId)}`)
          : (n: number) => (n > 1 ? `A posé ${n} questions sous ${titre(leconId)}` : `A posé une question sous ${titre(leconId)}`);
        return [{ ...base, genre: "commentaire", systeme: false, cle: `commentaire:${leconId}:${reponse ? "r" : "q"}`, texte }];
      }
      case "acces.ouvert":
      case "acces.prolonge":
      case "acces.retire":
      case "acces.retabli": {
        const d = detailsAcces.safeParse(a.details);
        if (!d.success) return [];
        const quoi = { "acces.ouvert": "ouvert", "acces.prolonge": "prolongé", "acces.retire": "retiré", "acces.retabli": "rétabli" }[a.type];
        const comment = a.type === "acces.ouvert" && d.data.origine ? ` ${ORIGINE[d.data.origine] ?? ""}`.trimEnd() : "";
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${d.data.tag}`, texte: () => `Accès ${guillemets(d.data.tag)} ${quoi}${comment}` }];
      }
      // Invitation renvoyée par l'équipe : depuis le menu (un élève) ou la vue « À relancer » (en masse).
      case "invitation.renvoyee":
      case "invitation.relancee": {
        const masse = a.type === "invitation.relancee";
        return [
          {
            ...base,
            genre: "acces",
            systeme: true,
            cle: a.type,
            texte: (n: number) => `${n > 1 ? `Invitation renvoyée ${n} fois` : "Invitation renvoyée"}${masse ? ", relance en masse" : ""}`,
          },
        ];
      }
      case "acces.solde": {
        const d = detailsAcces.safeParse(a.details);
        if (!d.success) return [];
        return [
          {
            ...base,
            genre: "acces",
            systeme: true,
            cle: `${a.type}:${d.data.tag}`,
            texte: () => `Accès ${guillemets(d.data.tag)} payé en entier, ouvert à vie`,
          },
        ];
      }
      case "acces.solde_refuse":
      case "acces.fin_programmee": {
        const d = detailsAcces.safeParse(a.details);
        if (!d.success) return [];
        const texte =
          a.type === "acces.solde_refuse"
            ? `Accès ${guillemets(d.data.tag)} fermé, dernière échéance non payée`
            : `Fin de l’accès ${guillemets(d.data.tag)} programmée (abonnement résilié)`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "acces.abonnement": {
        const d = detailsAcces.safeParse(a.details);
        if (!d.success) return [];
        return [
          { ...base, genre: "acces", systeme: true, cle: `${a.type}:${d.data.tag}`, texte: () => `Accès ${guillemets(d.data.tag)} passé en abonnement payant` },
        ];
      }
      case "acces.email_non_envoye": {
        const d = detailsEmailNonEnvoye.safeParse(a.details);
        if (!d.success) return [];
        const quoi = d.data.offre ? ` de l’offre ${guillemets(d.data.offre)}` : d.data.tag ? ` ${guillemets(d.data.tag)}` : "";
        const pourquoi = d.data.raison === "quota" ? " (quota du jour des e-mails atteint)" : "";
        const texte = `E-mail d’accès${quoi} non envoyé${pourquoi}${FINE}: renvoyez le lien de connexion depuis le menu de l’accès`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      // E-mail d'un achat finalement parti (lib/email-achat.ts)
      case "acces.email_renvoye": {
        const d = detailsEmailNonEnvoye.safeParse(a.details);
        if (!d.success) return [];
        const texte = `E-mail d’accès${d.data.offre ? ` de l’offre ${guillemets(d.data.offre)}` : ""} envoyé par un nouvel essai`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "achat.paiement_differe": {
        const d = detailsPaiementDiffere.safeParse(a.details);
        if (!d.success) return [];
        const texte = `Paiement de ${guillemets(d.data.offre)} en attente (prélèvement), l’accès s’ouvrira à l’encaissement`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "attestation.emise": {
        const d = detailsAttestation.safeParse(a.details);
        if (!d.success) return [];
        const quoi = d.data.type === "FIN" ? "de fin de formation" : "d’inscription";
        const texte = `A édité son attestation ${quoi} de ${guillemets(d.data.formation)} (n° ${d.data.code})`;
        return [{ ...base, genre: "document", systeme: false, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "compte.google_relie":
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => "Première connexion avec Google, compte Google relié" }];
      // Adresse de connexion changée par l'équipe (« Modifier l'élève », menu « … » de la fiche)
      case "eleve.adresse_modifiee": {
        const d = detailsAdresseModifiee.safeParse(a.details);
        if (!d.success) return [];
        const texte = `Adresse de connexion changée par l’équipe (avant${FINE}: ${d.data.avant})`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      // E-mail écrit par l'équipe depuis la fiche (« Écrire à l'élève ») : l'objet seulement, le message reste dans sa boîte
      case "email.equipe": {
        const d = detailsEmailEquipe.safeParse(a.details);
        if (!d.success) return [];
        const texte = `E-mail de l’équipe envoyé${FINE}: ${guillemets(d.data.objet)}`;
        return [{ ...base, genre: "email", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "offre.surreservation": {
        const d = detailsSurreservation.safeParse(a.details);
        if (!d.success) return [];
        const { offre, inscrits, places } = d.data;
        const texte = `Inscrit à ${guillemets(offre)} au-delà des places (${inscrits} inscrits pour ${places} place${places > 1 ? "s" : ""})`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "echeances.non_planifiees": {
        const d = detailsEcheances.safeParse(a.details);
        if (!d.success) return [];
        const texte = `Paiement en plusieurs fois${d.data.offre ? ` de ${guillemets(d.data.offre)}` : ""}${FINE}: date d’arrêt non posée chez Stripe, à poser à la main`;
        return [{ ...base, genre: "acces", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "fin.non_envoyee": {
        const d = detailsFinNonEnvoyee.safeParse(a.details);
        if (!d.success) return [];
        const quoi = d.data.portee === "module" ? `du module ${guillemets(d.data.titre)}` : `de la formation ${guillemets(d.data.titre)}`;
        return [
          {
            ...base,
            genre: "lecon",
            systeme: true,
            cle: `${a.type}:${a.id}`,
            texte: () => `E-mail de fin ${quoi} non envoyé, abandonné après plusieurs essais`,
          },
        ];
      }
      case "sujet.valide":
      case "sujet.a_revoir": {
        const d = detailsSujet.safeParse(a.details);
        if (!d.success) return [];
        const texte = a.type === "sujet.valide" ? `Sujet de projet validé (${guillemets(d.data.tag)})` : `Sujet de projet à revoir (${guillemets(d.data.tag)})`;
        return [{ ...base, genre: "atelier", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "etiquette.ajoutee":
      case "etiquette.retiree": {
        const d = detailsEtiquette.safeParse(a.details);
        if (!d.success) return [];
        const verbe = a.type === "etiquette.ajoutee" ? (d.data.cree ? "créé et ajouté" : "ajouté") : "retiré";
        // À la main : l'admin ; sinon, d'où vient la pose (« API d’accès »), quand ce n'est pas une adresse.
        const comment = d.data.source === "MAIN" ? " à la main" : d.data.par && !d.data.par.includes("@") ? ` (${d.data.par})` : "";
        return [{ ...base, genre: "tag", systeme: true, cle: `${a.type}:${a.id}`, texte: () => `Tag ${guillemets(d.data.tag)} ${verbe}${comment}` }];
      }
      case "automatisation.alerte_envoyee": {
        // Comme « alerte mise en file » : le nom choisi s'il y en a un, puis ce qui l'a déclenchée
        const d = detailsAutomatisation.pick({ nom: true, declencheur: true, source: true }).loose().safeParse(a.details);
        if (!d.success) return [];
        const texte = `Alerte${d.data.nom ? ` de l’automatisation ${guillemets(d.data.nom)}` : ""} envoyée à l’équipe${FINE}: ${QUAND[d.data.declencheur](d.data.source)}`;
        return [{ ...base, genre: "automatisation", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      case "automatisation.appliquee":
      case "automatisation.arretee":
      case "automatisation.echec":
      case "automatisation.reportee":
      case "automatisation.attente":
      case "automatisation.condition":
      case "automatisation.objectif": {
        const d = detailsAutomatisation.safeParse(a.details);
        if (!d.success) return [];
        // Sans action ni étape : échec de tout l'événement, avant ses workflows.
        const qui =
          d.data.action || d.data.etape || a.type !== "automatisation.echec"
            ? `Automatisation${d.data.nom ? ` ${guillemets(d.data.nom)}` : ""}`
            : "Automatisations";
        const etape = d.data.etape ? ` (étape ${guillemets(d.data.etape)})` : "";
        const quand = QUAND[d.data.declencheur](d.data.source);
        const max = d.data.essaisMax ?? 3;
        const suite = d.data.definitive
          ? ", abandon (erreur qu’un nouvel essai ne corrigera pas)"
          : d.data.dernier
            ? `, abandon après ${d.data.essai ?? max} essai${(d.data.essai ?? max) > 1 ? "s" : ""}`
            : d.data.essai
              ? `, nouvel essai prévu (essai ${d.data.essai} sur ${max})`
              : "";
        const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
        const texte =
          a.type === "automatisation.appliquee"
            ? `${qui}${FINE}: ${quand}, ${effetAutomatisation(d.data)}`
            : a.type === "automatisation.attente"
              ? `${qui}${FINE}: ${quand}, attente de ${d.data.duree ?? "quelque temps"}${d.data.reprise ? `, reprise le ${repriseLe(d.data.reprise)}` : ""}`
              : a.type === "automatisation.condition"
                ? `${qui}${FINE}: ${quand}, ${minuscule(d.data.etape ?? "condition")}${FINE}? ${d.data.resultat ? "Oui" : "Non"}`
                : a.type === "automatisation.objectif"
                  ? `${qui} terminée, objectif atteint${FINE}: le membre ${d.data.objectif ?? "a atteint l’objectif"} (après ${quand})`
                  : a.type === "automatisation.reportee"
                    ? `${qui} reportée après ${quand}${etape}${FINE}: e-mail retenu par le quota du jour, ${repriseEmail(d.data.reprise)}`
                    : a.type === "automatisation.arretee"
                      ? d.data.raison === "sortie"
                        ? `${qui} arrêtée après ${quand}${FINE}: sortie demandée par ${d.data.par ?? "une autre automatisation"}`
                        : d.data.raison === "etape_supprimee"
                          ? `${qui} arrêtée après ${quand}${FINE}: l’étape qu’elle attendait${d.data.etape ? ` (${guillemets(d.data.etape)})` : ""} a été supprimée`
                          : `${qui} non lancée après ${quand}${FINE}: ${
                              d.data.raison === "boucle"
                                ? "déjà lancée dans cette chaîne"
                                : d.data.raison === "aucune_etape"
                                  ? "elle n’a aucune étape"
                                  : d.data.raison === "aucune_action"
                                    ? "elle n’a aucune action"
                                    : "trop d’automatisations enchaînées (3 au plus)"
                            }`
                      : `${qui} en échec après ${quand}${etape}${d.data.erreur ? `${FINE}: ${d.data.erreur.replace(/\.$/, "")}` : ""}${suite}`;
        return [{ ...base, genre: "automatisation", systeme: true, cle: `${a.type}:${a.id}`, texte: () => texte }];
      }
      default:
        return [];
    }
  });

  // Suites identiques (même geste, même leçon, moins de 10 min entre deux) : une seule ligne qui les compte.
  const groupes: { tete: Brut; precedent: Brut; nombre: number }[] = [];
  for (const b of bruts) {
    const courant = groupes.at(-1);
    if (courant && courant.tete.cle === b.cle && courant.precedent.date.getTime() - b.date.getTime() <= ECART_REGROUPEMENT) {
      courant.precedent = b;
      courant.nombre += 1;
    } else groupes.push({ tete: b, precedent: b, nombre: 1 });
  }
  const activite: EvenementActivite[] = groupes.map(({ tete, nombre }) => ({
    id: tete.id,
    date: tete.date.toISOString(),
    genre: tete.genre,
    systeme: tete.systeme,
    texte: tete.texte(nombre),
    nombre,
  }));

  // Progression par formation ; la formation suivie (dernière où il est passé) est celle que la fiche déplie.
  const progression = formations
    .map((f) => {
      const modules = f.modules
        .map((m) => ({
          id: m.id,
          titre: m.titre,
          // Module optionnel (bonus) : sa barre reste, il ne compte pas dans celle de la formation
          optionnel: m.optionnel,
          etats: m.lecons.map((l) => (l.progressions[0]?.statut === "TERMINEE" ? "terminee" : l.progressions[0] ? "en_cours" : "a_venir")),
        }))
        .filter((m) => m.etats.length > 0);
      const passages = f.modules.flatMap((m) => m.lecons.flatMap((l) => l.progressions.map((p) => p.updatedAt.getTime())));
      return {
        id: f.id,
        slug: f.slug,
        titre: f.titre,
        brouillon: f.statut !== "PUBLIEE",
        publiee: f.statut === "PUBLIEE",
        modules,
        total: modules.reduce((n, m) => n + (m.optionnel ? 0 : m.etats.length), 0),
        terminees: modules.reduce((n, m) => n + (m.optionnel ? 0 : m.etats.filter((e) => e === "terminee").length), 0),
        derniere: passages.length ? new Date(Math.max(...passages)) : null,
      };
    })
    // Publiées d'abord, la plus récemment suivie en tête ; les brouillons (invisibles des élèves) en fin de colonne.
    .toSorted((a, b) => Number(a.brouillon) - Number(b.brouillon) || (b.derniere?.getTime() ?? -1) - (a.derniere?.getTime() ?? -1));
  const suivie = formationSuivie(progression);

  // Au jour près pour une visite (VisiteJour), à la minute pour une session ou une leçon.
  const precises = [derniereSession?.updatedAt, derniereProgression?.updatedAt].filter((d): d is Date => d instanceof Date);
  const precise = precises.length ? new Date(Math.max(...precises.map((d) => d.getTime()))) : null;
  const visite = derniereVisite?.jour ?? null;
  const derniereActivite: DerniereActivite | null =
    visite && (!precise || visite.toISOString().slice(0, 10) > partiesParis(precise).jour)
      ? { date: visite, precise: false }
      : precise
        ? { date: precise, precise: true }
        : null;

  return {
    id: eleve.id,
    nom: eleve.name,
    email: eleve.email,
    admin: eleve.role === "ADMIN",
    depuis: eleve.createdAt,
    jamaisConnecte: !eleve.emailVerified,
    derniereActivite,
    questions,
    acces: eleve.acces.map((a) => ({ ...a, statut: statutAcces(a, maintenant), finPassee: a.fin !== null && a.fin <= maintenant })),
    progression: progression.map(({ derniere, ...f }) => ({ ...f, derniere: derniere?.toISOString() ?? null })),
    suivie: suivie?.id ?? null,
    activite,
    automatisationsEnCours: executions.map((x) => ({
      id: x.id,
      automatisationId: x.automatisation.id,
      nom: x.automatisation.nom ?? (x.automatisation.declencheur ? LIBELLE_DECLENCHEUR[x.automatisation.declencheur] : "Automatisation"),
      // Étape en cours ou attendue : attente (reprise), nouvel essai prévu, ou en train d'avancer
      etat: x.attenteJusquA
        ? { genre: "attente" as const, reprise: x.attenteJusquA }
        : x.statut === "EN_ATTENTE"
          ? { genre: x.essais ? ("essai" as const) : ("report" as const), reprise: x.reprendreLe, erreur: x.derniereErreur }
          : { genre: "en_cours" as const },
      etape: x.etapeResume,
    })),
    maintenant,
  };
}

// ---------- Relevé d'assiduité (CSV) ----------

// Preuve d'assiduité pour un organisme de formation (élèves venus du CPF) : tout ce que l'espace sait de la présence de
// l'élève, en sections (identité, accès, jours de présence, leçons terminées, vidéos, quiz, dépôts d'atelier), dates et
// heures de Paris. CSV pour tableur français : UTF-8 avec BOM (accents lus par Excel), séparateur « ; », fins de ligne
// CRLF. Une cellule qui commencerait par = + - @ est préfixée d'une apostrophe : un tableur ne l'exécute pas.

const ORIGINE_CSV = { ACHAT: "Achat", IMPORT_CIRCLE: "Import Circle", MANUEL: "Donné à la main", AUTOMATISATION: "Automatisation" } as const;
const OUI_NON = (oui: boolean) => (oui ? "Oui" : "Non");
const ORIGINE_PRESENCE_CSV = { REJOINDRE: `A rejoint (bouton ${guillemets("Rejoindre")})`, ADMIN: "Notée à la main par l’équipe" } as const;
const STATUT_SUJET_CSV = { EN_ATTENTE: "En attente de validation", VALIDE: "Validé", A_REVOIR: "À revoir" } as const;

type Cellule = string | number | null | undefined;

function cellule(valeur: Cellule) {
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "number") return String(valeur);
  let texte = valeur.replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t]/.test(texte)) texte = `'${texte}`;
  return /[;"\n]/.test(texte) || texte !== texte.trim() ? `"${texte.replace(/"/g, '""')}"` : texte;
}

// « 2026-10-31 » → « 31/10/2026 », lu comme une date par un tableur français.
const jourFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const jourParis = (d: Date | null) => (d ? jourFr(partiesParis(d).jour) : "");
const heureParis = (d: Date | null) => (d ? partiesParis(d).heure : "");
// Durée en h:mm:ss, qu'un tableur additionne.
function duree(secondes: number | null) {
  if (secondes === null) return "";
  const s = Math.max(0, Math.round(secondes));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const LECON_CSV = {
  select: { titre: true, type: true, dureeSecondes: true, module: { select: { titre: true, formation: { select: { titre: true } } } } },
} as const;

export async function releveAssiduite(id: string) {
  const eleve = await prisma.user.findUnique({ where: { id }, select: { name: true, email: true, createdAt: true } });
  if (!eleve) return null;
  const maintenant = new Date();

  const [acces, visites, progressions, tentatives, depots, presences, sujets] = await Promise.all([
    prisma.acces.findMany({
      where: { userId: id },
      orderBy: { debut: "asc" },
      select: {
        origine: true,
        debut: true,
        fin: true,
        retireLe: true,
        motifRetrait: true,
        abonnementStripeId: true,
        echeancesFinPrevue: true,
        tag: { select: { nom: true } },
      },
    }),
    prisma.visiteJour.findMany({ where: { userId: id }, orderBy: { jour: "asc" }, select: { jour: true } }),
    prisma.progression.findMany({
      where: { userId: id },
      orderBy: [{ termineeLe: "asc" }, { updatedAt: "asc" }],
      select: { statut: true, positionSecondes: true, termineeLe: true, updatedAt: true, lecon: LECON_CSV },
    }),
    prisma.tentativeQuiz.findMany({
      where: { userId: id },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, score: true, reussie: true, reponses: true, lecon: LECON_CSV },
    }),
    prisma.depotAtelier.findMany({
      where: { userId: id },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, statut: true, corrigeLe: true, lecon: LECON_CSV },
    }),
    // Présences aux lives (bootcamps) : notées par le clic sur « Rejoindre » ou cochées par l'équipe
    prisma.presenceLive.findMany({
      where: { userId: id },
      orderBy: { evenement: { debut: "asc" } },
      select: { source: true, createdAt: true, evenement: { select: { titre: true, debut: true, fin: true, tags: { select: { nom: true } } } } },
    }),
    prisma.sujetProjet.findMany({
      where: { userId: id },
      orderBy: { createdAt: "asc" },
      select: { texte: true, statut: true, commentaire: true, traiteLe: true, createdAt: true, updatedAt: true, tag: { select: { nom: true } } },
    }),
  ]);

  const terminees = progressions.filter((p) => p.statut === "TERMINEE" && p.termineeLe);
  const videos = progressions.filter((p) => p.lecon.type === "VIDEO").toSorted((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
  const place = (l: (typeof progressions)[number]["lecon"]) => [l.module.formation.titre, l.module.titre, l.titre];

  const lignes: Cellule[][] = [];
  const section = (titre: string, entete: string[], corps: Cellule[][], vide: string) => {
    lignes.push([], [titre], entete, ...(corps.length ? corps : [[vide]]));
  };

  lignes.push(
    ["Relevé d’assiduité"],
    ["Élève", eleve.name],
    ["Adresse e-mail", eleve.email],
    ["Compte créé le", jourParis(eleve.createdAt)],
    ["Relevé édité le", `${jourParis(maintenant)} à ${heureParis(maintenant)}`],
    ["Fuseau horaire", "Heure de Paris"],
    ["Jours de présence", visites.length],
    ["Leçons terminées", terminees.length],
    ["Quiz tentés", tentatives.length],
    ["Livrables déposés", depots.length],
    ["Présences aux lives", presences.length],
    ["Sujets de projet déposés", sujets.length],
  );

  section(
    "Accès",
    ["Groupe d’accès", "Origine", "Début", "Fin", "Retiré le", "Motif du retrait", "Paiement"],
    acces.map((a) => [
      a.tag.nom,
      ORIGINE_CSV[a.origine],
      jourParis(a.debut),
      jourParis(a.fin),
      jourParis(a.retireLe),
      a.motifRetrait,
      a.echeancesFinPrevue
        ? a.abonnementStripeId
          ? `En plusieurs fois, échéances jusqu’au ${jourParis(a.echeancesFinPrevue)}`
          : "En plusieurs fois, payé en entier"
        : a.abonnementStripeId
          ? "Abonnement"
          : "",
    ]),
    "Aucun accès.",
  );

  // VisiteJour : un jour de Paris, stocké tel quel (minuit UTC) ; notée à l'ouverture d'une leçon.
  section(
    "Jours de présence (ouverture d’au moins une leçon)",
    ["Date"],
    visites.map((v) => [jourFr(v.jour.toISOString().slice(0, 10))]),
    "Aucun jour de présence enregistré.",
  );

  section(
    "Leçons terminées",
    ["Date", "Heure", "Formation", "Module", "Leçon", "Type"],
    terminees.map((p) => [jourParis(p.termineeLe), heureParis(p.termineeLe), ...place(p.lecon), LIBELLE_TYPE[p.lecon.type]]),
    "Aucune leçon terminée.",
  );

  // Seule la dernière position de lecture est gardée (reprise de la vidéo), pas un temps cumulé : une vidéo vue
  // jusqu'au bout est marquée terminée (90 % lus).
  section(
    "Vidéos (dernière position de lecture)",
    ["Dernière lecture le", "Heure", "Formation", "Module", "Leçon", "Durée de la vidéo", "Dernière position de lecture", "Vue jusqu’au bout"],
    videos.map((p) => [
      jourParis(p.updatedAt),
      heureParis(p.updatedAt),
      ...place(p.lecon),
      duree(p.lecon.dureeSecondes),
      duree(p.lecon.dureeSecondes !== null ? Math.min(p.positionSecondes, p.lecon.dureeSecondes) : p.positionSecondes),
      OUI_NON(p.statut === "TERMINEE"),
    ]),
    "Aucune vidéo commencée.",
  );

  section(
    "Quiz",
    ["Date", "Heure", "Formation", "Module", "Leçon", "Bonnes réponses", "Questions", "Score (%)", "Réussi"],
    tentatives.map((t) => {
      const questions = Array.isArray(t.reponses) ? t.reponses.length : null;
      return [
        jourParis(t.createdAt),
        heureParis(t.createdAt),
        ...place(t.lecon),
        t.score,
        questions,
        questions ? Math.round((t.score / questions) * 100) : null,
        OUI_NON(t.reussie),
      ];
    }),
    "Aucun quiz tenté.",
  );

  section(
    "Livrables",
    ["Date", "Heure", "Formation", "Module", "Leçon", "Statut", "Corrigé le"],
    depots.map((d) => [
      jourParis(d.createdAt),
      heureParis(d.createdAt),
      ...place(d.lecon),
      d.statut === "CORRIGE" ? "Corrigé" : "Déposé, à corriger",
      jourParis(d.corrigeLe),
    ]),
    "Aucun livrable déposé.",
  );

  // Présence d'un bootcamp : date et heure du live (Paris), et comment elle a été notée. Pas de ligne : pas venu.
  section(
    "Présences aux lives",
    ["Date du live", "Heure de début", "Heure de fin", "Live", "Groupes d’accès du live", "Origine", "Notée le", "Heure"],
    presences.map((p) => [
      jourParis(p.evenement.debut),
      heureParis(p.evenement.debut),
      heureParis(p.evenement.fin),
      p.evenement.titre,
      p.evenement.tags.map((t) => t.nom).join(", "),
      ORIGINE_PRESENCE_CSV[p.source],
      jourParis(p.createdAt),
      heureParis(p.createdAt),
    ]),
    "Aucune présence notée à un live.",
  );

  // Sujet de projet d'un bootcamp : dépôt (et dernière modification), décision de l'équipe et son commentaire.
  section(
    "Sujets de projet",
    ["Déposé le", "Heure", "Groupe d’accès", "Sujet", "Dernière modification le", "Statut", "Décision le", "Commentaire de l’équipe"],
    sujets.map((s) => [
      jourParis(s.createdAt),
      heureParis(s.createdAt),
      s.tag.nom,
      s.texte,
      `${jourParis(s.updatedAt)} ${heureParis(s.updatedAt)}`,
      STATUT_SUJET_CSV[s.statut],
      s.traiteLe ? `${jourParis(s.traiteLe)} ${heureParis(s.traiteLe)}` : "",
      s.commentaire,
    ]),
    "Aucun sujet de projet déposé.",
  );

  const csv = `﻿${lignes.map((l) => l.map(cellule).join(";")).join("\r\n")}\r\n`;
  const nom = slugifier(eleve.name).slice(0, 60).replace(/-+$/g, "") || "eleve";
  return { csv, fichier: `assiduite-${nom}-${partiesParis(maintenant).jour}.csv` };
}
