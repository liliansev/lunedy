import "server-only";
import { cache } from "react";
import type { MomentReponse, StatutInscription, TypeQuestionnaire } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { BAREME_DEFAUT, type ObjetEvalue } from "@/lib/qualiopi/jury/calcul";
import { baremeInstantane, lireInstantane } from "@/lib/qualiopi/jury/instantane";
import { leconsComptees } from "@/lib/lecons-comptees";
import { fonctionActive } from "@/lib/fonctions";
import { creneauOuvert, type EtatCreneau, etatCreneau, fenetreReunion, fenetreSignature, raisonNonAttendu } from "@/lib/qualiopi/emargement-regles";
import { cheminConvention } from "@/lib/qualiopi/lien-convention";
import { SELECTION_LIVE_SALLES, SELECTION_SALLES, sallesDuCreneau, sallesDuStagiaire } from "@/lib/qualiopi/salles";
import { lireReglagesQualiopi, manquesOrganisme, type ReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { modeleConvention } from "@/lib/validations/qualiopi";
import { questionnairePour } from "@/lib/qualiopi/questionnaires";

// Parcours du stagiaire (espace /parcours) : pour chaque inscription à une session, les étapes que Qualiopi demande,
// dans l'ordre, chacune faite, à faire ou pas encore ouverte (avec sa date d'ouverture quand elle en a une) :
// 1. accueil : livret d'accueil et règlement intérieur à lire et accepter (indicateur 9), s'il y a au moins un des deux ;
// 2. recueil des besoins (BESOINS) puis évaluation d'entrée (EVALUATION, ENTREE), avant de commencer (indicateurs 4 et 8) ;
// 3. la formation elle-même : leçons publiées terminées, jalons exclus ;
// 4. émargement des créneaux de la session (à signer maintenant, à venir, signés, manqués), puis l'épreuve de
//    certification avec jury quand la session en a une (convocation, auto-évaluation, résultat à signer après le gel) ;
// 5. évaluation de sortie (EVALUATION, SORTIE) et satisfaction à chaud : ouvertes quand la formation est finie, la fin
//    de session passée, ou l'inscription TERMINEE (indicateurs 11 et 30) ;
// 6. satisfaction à froid : ouverte 90 jours après la fin de la session, ou dès que l'e-mail est parti (froidEnvoyeLe) ;
// 7. documents : certificat de réalisation (TERMINEE ou ABANDON) et attestation de fin de formation (TERMINEE).
// L'étape d'accueil porte aussi la convocation et, pour un particulier à ses frais, son contrat de formation (dès que le
// tarif et l'identité de l'organisme permettent de l'éditer) ; sans livret ni règlement, elle ne montre que ces documents.
// Un questionnaire absent (aucun actif de ce type, ni propre à la formation ni commun) : son étape disparaît.
// Une inscription abandonnée ne garde que ce qui a été fait et ses documents ; abandonnée depuis plus de 180 jours,
// elle n'apparaît plus.

export type EtatEtape = "faite" | "a_faire" | "fermee";

export type CleEtape =
  | "accueil"
  | "besoins"
  | "evaluation_entree"
  | "formation"
  | "emargement"
  | "jury"
  | "evaluation_sortie"
  | "satisfaction_chaud"
  | "satisfaction_froid"
  | "documents";

// Un passage d'épreuve de certification avec jury (pack Qualiopi) : à planifier (pas de date), à venir, résultat attendu
// (passage commencé, grille pas encore signée par le jury), résultat à signer (grille gelée), signé, absent.
export type EtatPassage = "a_planifier" | "a_venir" | "resultat_attendu" | "a_signer" | "signe" | "absent";

export type PassageParcours = {
  id: string;
  titre: string;
  debut: Date | null;
  etat: EtatPassage;
  decision: "VALIDE" | "NON_VALIDE" | null;
  // Mot de la grille : bloc, certification ou épreuve
  objet: ObjetEvalue;
  signeLe: Date | null;
  href: string;
};

export type CreneauParcours = {
  id: string;
  debut: Date;
  fin: Date;
  intitule: string | null;
  etat: EtatCreneau;
  ouvre: Date;
  ferme: Date;
  signeLe: Date | null;
  href: string;
  // Ouverture de « Rejoindre », tant qu'elle est à venir
  reunionOuvre: Date | null;
  // Salles de réunion du stagiaire. `rejoindre` : l'adresse de « Rejoindre », seulement de 15 min avant le début à 30 min
  // après la fin ; le lien de la réunion lui-même n'est jamais envoyé à la page.
  salles: { id: string; libelle: string; formateur: string | null; rejoindre: string | null }[];
  // Le créneau a des salles, mais aucune où ce stagiaire est attendu
  sansSalle: boolean;
};

export type Etape = {
  cle: CleEtape;
  etat: EtatEtape;
  // Où aller pour la faire (ou la revoir) ; vide quand il n'y a rien à ouvrir
  href: string | null;
  // Faite le… (réponse, acceptation) ; ouverte le… (fermée)
  faiteLe: Date | null;
  ouvreLe: Date | null;
  // Questionnaire de l'étape (type et moment), pour les étapes de questionnaire
  questionnaire?: { type: TypeQuestionnaire; moment: MomentReponse; score: number | null };
  progression?: { terminees: number; total: number };
  creneaux?: CreneauParcours[];
  passages?: PassageParcours[];
  documents?: { cle: "certificat" | "attestation" | "convocation" | "contrat" | "contrat_a_signer" | "grille"; href: string }[];
};

export type ParcoursInscription = {
  id: string;
  statut: StatutInscription;
  session: { id: string; nom: string; debut: Date; fin: Date; modalite: string; lieu: string | null };
  formation: { id: string; slug: string; titre: string };
  etapes: Etape[];
  // La session a commencé : ce qui devait se faire avant est en retard
  commencee: boolean;
  // Créneau dont le stagiaire rejoint la salle maintenant
  enCours: CreneauParcours | null;
  // La prochaine chose à faire : un créneau à signer maintenant d'abord (il ne dure qu'une journée), sinon la première
  // étape à faire dans l'ordre ; vide quand tout est fait ou pas encore ouvert.
  prochaine: Etape | null;
};

const JOUR_MS = 86_400_000;
export const DELAI_FROID_JOURS = 90;
const OUBLI_ABANDON_JOURS = 180;

// Adresse d'un questionnaire : /parcours/<inscription>/questionnaire/<type>?moment=<moment> (type en minuscules à tirets,
// « satisfaction-froid » ; le moment seulement pour l'évaluation des acquis, « entree » ou « sortie »).
export const slugType = (type: TypeQuestionnaire) => type.toLowerCase().replace(/_/g, "-");
export function typeDuSlug(slug: string): TypeQuestionnaire | null {
  const type = decodeURIComponent(slug).toUpperCase().replace(/-/g, "_");
  return type === "BESOINS" || type === "EVALUATION" || type === "SATISFACTION_CHAUD" || type === "SATISFACTION_FROID" ? type : null;
}
export function lienQuestionnaire(inscriptionId: string, type: TypeQuestionnaire, moment: MomentReponse) {
  const base = `/parcours/${inscriptionId}/questionnaire/${slugType(type)}`;
  return moment === "UNIQUE" ? base : `${base}?moment=${moment.toLowerCase()}`;
}

// Étapes de questionnaire : type et moment
const ETAPES_QUESTIONNAIRE = {
  besoins: { type: "BESOINS", moment: "UNIQUE" },
  evaluation_entree: { type: "EVALUATION", moment: "ENTREE" },
  evaluation_sortie: { type: "EVALUATION", moment: "SORTIE" },
  satisfaction_chaud: { type: "SATISFACTION_CHAUD", moment: "UNIQUE" },
  satisfaction_froid: { type: "SATISFACTION_FROID", moment: "UNIQUE" },
} as const satisfies Partial<Record<CleEtape, { type: TypeQuestionnaire; moment: MomentReponse }>>;

// Ce qui devait se remplir avant de commencer ne se réclame plus une fois la formation terminée ; la page du questionnaire
// reste ouverte à qui en a le lien.
export const entreeDepassee = (e: Pick<Etape, "cle" | "etat">, statut: StatutInscription) =>
  statut === "TERMINEE" && e.etat === "a_faire" && (e.cle === "besoins" || e.cle === "evaluation_entree");

export function cleEtapeQuestionnaire(type: TypeQuestionnaire, moment: MomentReponse): CleEtape | null {
  const trouvee = Object.entries(ETAPES_QUESTIONNAIRE).find(([, v]) => v.type === type && v.moment === moment);
  return trouvee ? (trouvee[0] as CleEtape) : null;
}

const selectionInscription = {
  id: true,
  userId: true,
  statut: true,
  entreeLe: true,
  sortieLe: true,
  financement: true,
  typeStagiaire: true,
  tarifCentimes: true,
  reglementAccepteLe: true,
  froidEnvoyeLe: true,
  updatedAt: true,
  session: {
    select: {
      id: true,
      nom: true,
      debut: true,
      fin: true,
      modalite: true,
      lieu: true,
      lienVisio: true,
      formation: { select: { id: true, slug: true, titre: true } },
      creneaux: {
        orderBy: { debut: "asc" },
        select: { id: true, debut: true, fin: true, intitule: true, salles: SELECTION_SALLES, evenement: SELECTION_LIVE_SALLES },
      },
    },
  },
  reponses: { select: { moment: true, score: true, createdAt: true, questionnaire: { select: { type: true } } } },
  signatures: { select: { creneauId: true, signeLe: true } },
  user: { select: { email: true } },
  conventions: { where: { active: true, modele: "contrat" }, select: { id: true, statut: true, signataireEmail: true } },
  // Épreuves de certification : jamais les notes ni le résultat avant le gel (seulement la décision, posée au gel)
  passages: {
    orderBy: [{ debut: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    select: {
      id: true,
      statut: true,
      debut: true,
      figeLe: true,
      decision: true,
      candidatSigneLe: true,
      epreuve: { select: { intitule: true, instantane: true, grille: { select: { titre: true } } } },
    },
  },
} satisfies Prisma.InscriptionSelect;

type InscriptionLue = Prisma.InscriptionGetPayload<{ select: typeof selectionInscription }>;

// Leçons comptées de la formation (jalons et modules optionnels exclus) et celles que l'élève a terminées
async function progressionFormation(userId: string, formationId: string) {
  const lecons = leconsComptees({ formationId });
  const [total, terminees] = await Promise.all([
    prisma.lecon.count({ where: lecons }),
    prisma.progression.count({ where: { userId, statut: "TERMINEE", lecon: lecons } }),
  ]);
  return { total, terminees };
}

// Documents de l'étape d'accueil : convocation (sauf abandon) et contrat d'un particulier quand il peut être édité
function documentsAccueil(inscription: InscriptionLue, reglages: ReglagesQualiopi): NonNullable<Etape["documents"]> {
  if (inscription.statut === "ABANDON") return [];
  const base = `/api/qualiopi/inscriptions/${inscription.id}`;
  const documents: NonNullable<Etape["documents"]> = [{ cle: "convocation", href: `${base}/convocation` }];
  // Contrat envoyé à signer à cette adresse : son lien de signature, puis le document figé
  const envoye = inscription.conventions[0];
  if (envoye?.statut === "ENVOYEE" && envoye.signataireEmail === inscription.user.email.toLowerCase())
    return [...documents, { cle: "contrat_a_signer", href: cheminConvention(envoye.id) }];
  if (envoye) return [...documents, { cle: "contrat", href: `${base}/convention` }];
  const contratPret =
    modeleConvention(inscription) === "contrat" &&
    inscription.tarifCentimes !== null &&
    Boolean(reglages.organisme.mentionTva) &&
    !manquesOrganisme(reglages.organisme).length;
  if (contratPret) documents.push({ cle: "contrat", href: `${base}/convention` });
  return documents;
}

export const lienPassage = (inscriptionId: string, passageId: string) => `/parcours/${inscriptionId}/epreuve/${passageId}`;

function etatPassage(p: InscriptionLue["passages"][number], maintenant: Date): EtatPassage {
  if (p.statut === "ABSENT") return "absent";
  if (p.figeLe) return p.candidatSigneLe ? "signe" : "a_signer";
  if (p.statut === "A_PLANIFIER" || !p.debut) return "a_planifier";
  return p.debut > maintenant ? "a_venir" : "resultat_attendu";
}

const objetDe = (json: unknown): ObjetEvalue => {
  const instantane = lireInstantane(json);
  return instantane ? baremeInstantane(instantane).objet : BAREME_DEFAUT.objet;
};

// Étape « Épreuve de certification » : une ligne par passage. À faire quand un résultat attend la signature du candidat ;
// pas encore ouverte tant qu'un passage est à planifier, à venir ou en attente du jury (son lien reste ouvert : la page
// du passage montre la convocation et l'auto-évaluation) ; faite quand tout est signé ou que le candidat était absent.
// Chaque grille gelée se télécharge (PDF).
function etapeJury(inscription: InscriptionLue, maintenant: Date): Etape | null {
  if (!inscription.passages.length) return null;
  const passages: PassageParcours[] = inscription.passages.map((p) => ({
    id: p.id,
    titre: p.epreuve.intitule?.trim() || p.epreuve.grille.titre,
    debut: p.debut,
    etat: etatPassage(p, maintenant),
    decision: p.figeLe ? p.decision : null,
    objet: objetDe(p.epreuve.instantane),
    signeLe: p.candidatSigneLe,
    href: lienPassage(inscription.id, p.id),
  }));
  const aSigner = passages.find((p) => p.etat === "a_signer");
  const enAttente = passages.find((p) => p.etat === "a_venir" || p.etat === "resultat_attendu" || p.etat === "a_planifier");
  const signes = passages.flatMap((p) => (p.signeLe ? [p.signeLe] : []));
  const etat: EtatEtape = aSigner ? "a_faire" : enAttente ? "fermee" : "faite";
  return {
    cle: "jury",
    etat,
    href: (aSigner ?? enAttente ?? passages[0]).href,
    faiteLe: etat === "faite" && signes.length ? new Date(Math.max(...signes.map((d) => d.getTime()))) : null,
    ouvreLe: etat === "fermee" ? (passages.find((p) => p.etat === "a_venir")?.debut ?? null) : null,
    passages,
    documents: inscription.passages.filter((p) => p.figeLe).map((p) => ({ cle: "grille" as const, href: `/api/qualiopi/passages/${p.id}/grille` })),
  };
}

async function construire(inscription: InscriptionLue, reglages: ReglagesQualiopi, maintenant: Date): Promise<ParcoursInscription> {
  const accueilExiste = Boolean(reglages.livretMd || reglages.reglementMd);
  const { session } = inscription;
  const formationId = session.formation.id;
  const [besoins, evaluation, chaud, froid, progression] = await Promise.all([
    questionnairePour(formationId, "BESOINS"),
    questionnairePour(formationId, "EVALUATION"),
    questionnairePour(formationId, "SATISFACTION_CHAUD"),
    questionnairePour(formationId, "SATISFACTION_FROID"),
    progressionFormation(inscription.userId, formationId),
  ]);
  const existe: Record<TypeQuestionnaire, boolean> = {
    BESOINS: Boolean(besoins),
    EVALUATION: Boolean(evaluation),
    SATISFACTION_CHAUD: Boolean(chaud),
    SATISFACTION_FROID: Boolean(froid),
  };
  const reponse = (type: TypeQuestionnaire, moment: MomentReponse) => inscription.reponses.find((r) => r.questionnaire.type === type && r.moment === moment);

  const finie = progression.total > 0 && progression.terminees === progression.total;
  const sortieOuverte = finie || session.fin <= maintenant || inscription.statut === "TERMINEE";
  const froidLe = new Date(session.fin.getTime() + DELAI_FROID_JOURS * JOUR_MS);
  const froidOuvert = Boolean(inscription.froidEnvoyeLe) || maintenant >= froidLe;

  const etapes: Etape[] = [];
  const etapeQuestionnaire = (cle: keyof typeof ETAPES_QUESTIONNAIRE, ouverte: boolean, ouvreLe: Date | null) => {
    const { type, moment } = ETAPES_QUESTIONNAIRE[cle];
    if (!existe[type]) return;
    const r = reponse(type, moment);
    etapes.push({
      cle,
      etat: r ? "faite" : ouverte ? "a_faire" : "fermee",
      href: r || ouverte ? lienQuestionnaire(inscription.id, type, moment) : null,
      faiteLe: r?.createdAt ?? null,
      ouvreLe: r || ouverte ? null : ouvreLe,
      questionnaire: { type, moment, score: r?.score ?? null },
    });
  };

  const docsAccueil = documentsAccueil(inscription, reglages);
  if (accueilExiste) {
    etapes.push({
      cle: "accueil",
      etat: inscription.reglementAccepteLe ? "faite" : "a_faire",
      href: `/parcours/${inscription.id}/accueil`,
      faiteLe: inscription.reglementAccepteLe,
      ouvreLe: null,
      documents: docsAccueil,
    });
  } else if (docsAccueil.length) {
    // Ni livret ni règlement : l'accueil ne porte que les documents (rien à accepter, href vide)
    etapes.push({ cle: "accueil", etat: "faite", href: null, faiteLe: null, ouvreLe: null, documents: docsAccueil });
  }
  etapeQuestionnaire("besoins", true, null);
  // L'évaluation d'entrée se ferme une fois la sortie faite : passée après coup, elle fausserait la progression des acquis
  if (!(reponse("EVALUATION", "SORTIE") && !reponse("EVALUATION", "ENTREE"))) etapeQuestionnaire("evaluation_entree", true, null);
  etapes.push({
    cle: "formation",
    etat: finie ? "faite" : "a_faire",
    href: `/formations/${session.formation.slug}`,
    faiteLe: null,
    ouvreLe: null,
    progression,
  });

  const signes = new Map(inscription.signatures.map((s) => [s.creneauId, s.signeLe]));
  // Une séance hors de ses dates d'entrée et de sortie ne lui est pas proposée, sauf si elle porte déjà sa signature
  const seances = session.creneaux.filter((c) => signes.has(c.id) || !raisonNonAttendu(inscription, c));
  if (seances.length) {
    const creneaux: CreneauParcours[] = seances.map((c) => {
      const toutes = sallesDuCreneau(c, session).salles;
      const siennes = sallesDuStagiaire(toutes, inscription.id);
      return {
        id: c.id,
        debut: c.debut,
        fin: c.fin,
        intitule: c.intitule,
        salles: siennes.map((s) => ({
          id: s.id,
          libelle: s.libelle,
          formateur: s.formateur,
          rejoindre:
            inscription.statut !== "ABANDON" && creneauOuvert(c, maintenant)
              ? `/parcours/${inscription.id}/emargement/${c.id}/rejoindre?salle=${encodeURIComponent(s.id)}`
              : null,
        })),
        etat: etatCreneau(c, signes.has(c.id), reglages.fenetre, maintenant),
        ...fenetreSignature(c, reglages.fenetre),
        reunionOuvre: inscription.statut !== "ABANDON" && maintenant < fenetreReunion(c).ouvre ? fenetreReunion(c).ouvre : null,
        signeLe: signes.get(c.id) ?? null,
        href: `/parcours/${inscription.id}/emargement/${c.id}`,
        sansSalle: toutes.length > 0 && !siennes.length && maintenant <= fenetreReunion(c).ferme,
      };
    });
    const aSigner = creneaux.find((c) => c.etat === "a_signer");
    const aVenir = creneaux.find((c) => c.etat === "a_venir");
    etapes.push({
      cle: "emargement",
      etat: aSigner ? "a_faire" : aVenir ? "fermee" : "faite",
      href: aSigner?.href ?? null,
      faiteLe: null,
      ouvreLe: aSigner ? null : (aVenir?.ouvre ?? null),
      creneaux,
    });
  }

  const jury = etapeJury(inscription, maintenant);
  if (jury) etapes.push(jury);

  etapeQuestionnaire("evaluation_sortie", sortieOuverte, session.fin);
  etapeQuestionnaire("satisfaction_chaud", sortieOuverte, session.fin);
  etapeQuestionnaire("satisfaction_froid", froidOuvert, froidLe);

  const documents: NonNullable<Etape["documents"]> = [];
  if (inscription.statut === "TERMINEE" || inscription.statut === "ABANDON")
    documents.push({ cle: "certificat", href: `/api/qualiopi/inscriptions/${inscription.id}/certificat` });
  if (inscription.statut === "TERMINEE") documents.push({ cle: "attestation", href: `/api/qualiopi/inscriptions/${inscription.id}/attestation` });
  etapes.push({ cle: "documents", etat: documents.length ? "faite" : "fermee", href: null, faiteLe: null, ouvreLe: null, documents });

  // Abandon : ce qui a été fait (créneaux signés compris) et les documents, rien à faire de plus
  const gardees =
    inscription.statut === "ABANDON"
      ? etapes
          .filter((e) => e.cle === "documents" || e.etat === "faite" || (e.cle === "emargement" && e.creneaux?.some((c) => c.etat === "signe")))
          .map((e) => (e.cle === "emargement" ? { ...e, etat: "faite" as const, href: null, creneaux: e.creneaux?.filter((c) => c.etat === "signe") } : e))
      : etapes;

  // Créneaux dont une salle est ouverte. Deux se chevauchent quand ils se suivent de près (15 min avant, 30 min après) :
  // celui qui se déroule passe avant le suivant, puis avant celui qui vient de finir.
  const ouverts = gardees.flatMap((e) => e.creneaux ?? []).filter((c) => c.salles.some((s) => s.rejoindre));
  const enCours = ouverts.findLast((c) => c.debut <= maintenant && c.fin > maintenant) ?? ouverts.find((c) => c.debut > maintenant) ?? ouverts.at(-1) ?? null;
  const aSignerMaintenant = gardees.find((e) => e.cle === "emargement" && e.etat === "a_faire");
  return {
    id: inscription.id,
    statut: inscription.statut,
    session: { id: session.id, nom: session.nom, debut: session.debut, fin: session.fin, modalite: session.modalite, lieu: session.lieu },
    formation: session.formation,
    etapes: gardees,
    commencee: session.debut <= maintenant,
    enCours,
    // Formation terminée : les leçons restent ouvertes, sans être une étape à faire
    prochaine:
      aSignerMaintenant ??
      gardees.find((e) => e.etat === "a_faire" && !(e.cle === "formation" && inscription.statut === "TERMINEE") && !entreeDepassee(e, inscription.statut)) ??
      null,
  };
}

const visible = (i: { statut: StatutInscription; sortieLe: Date | null; updatedAt: Date }, maintenant: Date) =>
  i.statut !== "ABANDON" || maintenant.getTime() - (i.sortieLe ?? i.updatedAt).getTime() < OUBLI_ABANDON_JOURS * JOUR_MS;

// Toutes les inscriptions visibles de l'élève, les plus récentes sessions d'abord
export const parcoursDe = cache(async (userId: string): Promise<ParcoursInscription[]> => {
  const maintenant = new Date();
  const [inscriptions, reglages] = await Promise.all([
    prisma.inscription.findMany({ where: { userId }, select: selectionInscription, orderBy: { session: { debut: "desc" } } }),
    lireReglagesQualiopi(),
  ]);
  return Promise.all(inscriptions.filter((i) => visible(i, maintenant)).map((i) => construire(i, reglages, maintenant)));
});

// Nombre de choses à signer ou à remplir maintenant (contrat, présences, questionnaires, résultat de jury)
export const demarchesDues = (p: ParcoursInscription) =>
  p.statut === "ABANDON"
    ? 0
    : p.etapes.reduce((n, e) => {
        const contrat = e.documents?.some((d) => d.cle === "contrat_a_signer") ? 1 : 0;
        if (e.etat !== "a_faire" || e.cle === "formation" || entreeDepassee(e, p.statut)) return n + contrat;
        return n + contrat + (e.cle === "emargement" ? (e.creneaux?.filter((c) => c.etat === "a_signer").length ?? 0) : 1);
      }, 0);

// Étape que l'accueil met en avant : une salle ouverte ou une démarche due (signature, contrat, questionnaire). Les leçons
// ont leur propre carte.
export const aFaireHorsLecons = (p: ParcoursInscription) =>
  (p.statut === "INSCRIT" || p.statut === "EN_COURS" || p.statut === "TERMINEE") &&
  Boolean(p.enCours || (p.prochaine?.href && p.prochaine.cle !== "formation"));

// Une inscription de l'élève, seulement si elle est à lui (sinon vide : l'appelant répond introuvable)
export const parcoursInscription = cache(async (userId: string, inscriptionId: string): Promise<ParcoursInscription | null> => {
  const maintenant = new Date();
  const [inscription, reglages] = await Promise.all([
    prisma.inscription.findFirst({ where: { id: inscriptionId, userId }, select: selectionInscription }),
    lireReglagesQualiopi(),
  ]);
  if (!inscription || !visible(inscription, maintenant)) return null;
  return construire(inscription, reglages, maintenant);
});

// Lien « Mon parcours » de la barre latérale : seulement pour un élève inscrit à au moins une session
// Qualiopi coupé dans les réglages (Fonctions) : jamais (« Mon parcours » sort de la barre).
export const aDesInscriptions = cache(
  async (userId: string) => (await fonctionActive("qualiopi")) && (await prisma.inscription.count({ where: { userId } })) > 0,
);

// Carte de la session sur la page d'une formation : l'inscription de l'élève à une session de cette formation (en cours
// d'abord, sinon la plus récente ; jamais une inscription abandonnée)
// Qualiopi coupé dans les réglages (Fonctions) : aucune.
export const parcoursDeLaFormation = cache(async (userId: string, formationId: string) => {
  if (!(await fonctionActive("qualiopi"))) return null;
  const parcours = (await parcoursDe(userId)).filter((p) => p.formation.id === formationId && p.statut !== "ABANDON");
  // Une session en cours d'abord, sinon la plus récente
  return parcours.find((p) => p.statut === "INSCRIT" || p.statut === "EN_COURS") ?? parcours[0] ?? null;
});
