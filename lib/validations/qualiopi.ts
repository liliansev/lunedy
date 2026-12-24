import { z } from "zod";
import { adresseVisioValide, sallesCreneauSchema } from "@/lib/validations/salles";

// Pack Qualiopi (branche claude/qualiopi, 2026-11-14) : schémas partagés par l'admin, l'espace stagiaire, les documents
// et les pages publiques. Les données JSON de la base (Formation.fiche, Reglages.organisme, Questionnaire.questions,
// ReponseQuestionnaire.reponses) sont relues avec ces schémas.

const texteCourt = (max: number) => z.string().trim().max(max, `${max} caractères au plus.`);
export const texteFacultatif = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au plus.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

// ---------- Organisme (Reglages.organisme) ----------

const referentSchema = z.object({
  nom: texteFacultatif(120),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse invalide.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
});

export const siretSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s/g, ""))
  .refine((v) => v === "" || /^\d{14}$/.test(v), "Le SIRET compte 14 chiffres.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

// Mention de TVA des conventions et contrats : exonération des actions de formation professionnelle continue (article
// 261-4-4° a du CGI, sur attestation de la DREETS), franchise en base (article 293 B du CGI), ou TVA facturée à 20 %.
export const MENTIONS_TVA = ["exoneration", "franchise", "assujetti"] as const;
export const LIBELLES_MENTION_TVA: Record<(typeof MENTIONS_TVA)[number], string> = {
  exoneration: "Exonération de TVA, article 261-4-4° a du CGI",
  franchise: "TVA non applicable, art. 293 B du CGI",
  assujetti: "TVA facturée au taux de 20 %",
};
// Montants hors taxes : sans TVA facturée (exonération, franchise), le prix TTC est le prix HT
export const TAUX_TVA_NORMAL = 0.2;

export const organismeSchema = z.object({
  raisonSociale: texteCourt(200),
  siret: siretSchema,
  // Numéro de déclaration d'activité (11 chiffres), attribué par la DREETS
  nda: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s/g, ""))
    .refine((v) => v === "" || /^\d{11}$/.test(v), "Le numéro de déclaration d’activité compte 11 chiffres.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  adresse: texteFacultatif(300),
  codePostal: texteFacultatif(10),
  ville: texteFacultatif(120),
  representantNom: texteFacultatif(120),
  representantQualite: texteFacultatif(120),
  // Certification Qualiopi : numéro du certificat et catégories d'actions certifiées (texte libre)
  certificatQualiopi: texteFacultatif(200),
  referentPedagogique: referentSchema.optional(),
  referentAdministratif: referentSchema.optional(),
  referentHandicap: referentSchema.optional(),
  // Coordonnées et mentions des conventions, contrats et convocations
  telephone: texteFacultatif(40),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse invalide.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  mentionTva: z
    .union([z.enum(MENTIONS_TVA), z.literal("")])
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  conditionsReglement: texteFacultatif(2000),
  // Médiateur de la consommation (contrats avec les particuliers, article L612-1 du Code de la consommation)
  mediateur: texteFacultatif(500),
});
export type Organisme = z.infer<typeof organismeSchema>;

// ---------- Fiche publique d'une formation (Formation.fiche, indicateurs 1, 5 et 6) ----------

export const MODALITES_PEDAGOGIQUES = ["distanciel", "presentiel", "mixte"] as const;

export const ficheFormationSchema = z.object({
  // Page publique /programme/<slug>
  publique: z.boolean().default(false),
  objectifs: texteFacultatif(4000),
  prerequis: texteFacultatif(2000),
  publicVise: texteFacultatif(2000),
  dureeHeures: z.number().min(0).max(10000).nullable().optional(),
  modalite: z.enum(MODALITES_PEDAGOGIQUES).nullable().optional(),
  delaiAcces: texteFacultatif(1000),
  tarif: texteFacultatif(1000),
  methodes: texteFacultatif(4000),
  modalitesEvaluation: texteFacultatif(4000),
  accessibilite: texteFacultatif(2000),
  // Formation certifiante : intitulé de la certification, code RNCP ou RS, débouchés (indicateur 3)
  certification: texteFacultatif(500),
  debouches: texteFacultatif(2000),
});
export type FicheFormation = z.infer<typeof ficheFormationSchema>;

export const FICHE_VIDE: FicheFormation = { publique: false };

export function lireFiche(valeur: unknown): FicheFormation {
  const r = ficheFormationSchema.safeParse(valeur ?? {});
  return r.success ? r.data : FICHE_VIDE;
}

// ---------- Questionnaires ----------

export const TYPES_QUESTIONNAIRE = ["BESOINS", "EVALUATION", "SATISFACTION_CHAUD", "SATISFACTION_FROID"] as const;
export const LIBELLES_QUESTIONNAIRE: Record<(typeof TYPES_QUESTIONNAIRE)[number], string> = {
  BESOINS: "Recueil des besoins",
  EVALUATION: "Évaluation des acquis",
  SATISFACTION_CHAUD: "Satisfaction à chaud",
  SATISFACTION_FROID: "Satisfaction à froid",
};

const idQuestion = z.string().min(1).max(40);
const intitule = z.string().trim().min(1, "La question est vide.").max(500, "500 caractères au plus par question.");

const questionEchelle = z.object({
  id: idQuestion,
  type: z.literal("echelle"),
  intitule,
  obligatoire: z.boolean().default(true),
  // Note de 1 à 5 ; libellés des extrémités (« Pas du tout satisfait », « Très satisfait »)
  libelleMin: texteFacultatif(60),
  libelleMax: texteFacultatif(60),
});

const questionChoix = z
  .object({
    id: idQuestion,
    type: z.literal("choix"),
    intitule,
    obligatoire: z.boolean().default(true),
    options: z
      .array(z.string().trim().min(1, "Une réponse est vide.").max(300, "300 caractères au plus par réponse."))
      .min(2, "Deux réponses au moins.")
      .max(10, "Dix réponses au plus."),
    multiple: z.boolean().default(false),
    // Évaluation des acquis : index des bonnes réponses (vide : question sans bonne réponse, non notée)
    bonnes: z.array(z.number().int().min(0)).max(10).default([]),
  })
  .refine((q) => q.bonnes.every((b) => b < q.options.length), { message: "Une bonne réponse doit faire partie des réponses.", path: ["bonnes"] })
  .refine((q) => q.multiple || q.bonnes.length <= 1, { message: "Une seule bonne réponse pour un choix unique.", path: ["bonnes"] });

const questionTexte = z.object({
  id: idQuestion,
  type: z.literal("texte"),
  intitule,
  obligatoire: z.boolean().default(false),
});

export const questionQuestionnaireSchema = z.discriminatedUnion("type", [questionEchelle, questionChoix, questionTexte]);
export const questionsQuestionnaireSchema = z
  .array(questionQuestionnaireSchema)
  .min(1, "Ajoutez au moins une question.")
  .max(60, "60 questions au plus.")
  .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, "Deux questions portent le même identifiant.");
export type QuestionQuestionnaire = z.infer<typeof questionQuestionnaireSchema>;

export const questionnaireSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  formationId: z.string().min(1).max(40).nullable(),
  type: z.enum(TYPES_QUESTIONNAIRE),
  titre: z.string().trim().min(1, "Donnez un titre.").max(200),
  introduction: texteFacultatif(2000),
  questions: questionsQuestionnaireSchema,
  actif: z.boolean().default(true),
});

// Réponses envoyées par le stagiaire : { <id de question>: nombre | nombres | texte }
export const reponsesSchema = z.record(
  idQuestion,
  z.union([z.number().int().min(0).max(10), z.array(z.number().int().min(0).max(10)).max(10), z.string().trim().max(4000)]),
);
export type Reponses = z.infer<typeof reponsesSchema>;

export const repondreSchema = z.object({
  inscriptionId: z.string().min(1).max(40),
  questionnaireId: z.string().min(1).max(40),
  moment: z.enum(["UNIQUE", "ENTREE", "SORTIE"]),
  reponses: reponsesSchema,
});

// ---------- Sessions, inscriptions, émargement ----------

export const FINANCEMENTS = ["CPF", "OPCO", "FRANCE_TRAVAIL", "ENTREPRISE", "PERSONNEL", "AUTRE"] as const;
export const LIBELLES_FINANCEMENT: Record<(typeof FINANCEMENTS)[number], string> = {
  CPF: "CPF",
  OPCO: "OPCO",
  FRANCE_TRAVAIL: "France Travail",
  ENTREPRISE: "Entreprise",
  PERSONNEL: "Financement personnel",
  AUTRE: "Autre",
};
// Catégorie du stagiaire au bilan pédagogique et financier (Cerfa n° 10443*17, cadre F-1, lignes a à e)
export const TYPES_STAGIAIRE = ["SALARIE", "APPRENTI", "DEMANDEUR_EMPLOI", "PARTICULIER", "AUTRE"] as const;
export const LIBELLES_TYPE_STAGIAIRE: Record<(typeof TYPES_STAGIAIRE)[number], string> = {
  SALARIE: "Salarié d’un employeur privé",
  APPRENTI: "Apprenti",
  DEMANDEUR_EMPLOI: "Personne en recherche d’emploi",
  PARTICULIER: "Particulier à ses frais",
  AUTRE: "Autre (agent public, dirigeant non salarié…)",
};
// Catégorie tirée du financement quand l'équipe ne l'a pas choisie ; le CPF et « Autre » ne disent rien du statut de la
// personne (salariée, en recherche d'emploi…) : à préciser.
export function typeStagiaireDeduit(financement: (typeof FINANCEMENTS)[number]): (typeof TYPES_STAGIAIRE)[number] | null {
  if (financement === "ENTREPRISE" || financement === "OPCO") return "SALARIE";
  if (financement === "FRANCE_TRAVAIL") return "DEMANDEUR_EMPLOI";
  if (financement === "PERSONNEL") return "PARTICULIER";
  return null;
}
// Document à signer d'une inscription : convention (acheteur personne morale, article L6353-1 du Code du travail),
// contrat (personne physique à ses frais, L6353-3), rien pour le CPF (conditions générales de Mon Compte Formation,
// article D6353-1, III)
export type ModeleConvention = "convention" | "contrat";
export function modeleConvention(i: {
  financement: (typeof FINANCEMENTS)[number];
  typeStagiaire: (typeof TYPES_STAGIAIRE)[number] | null;
}): ModeleConvention | null {
  if (i.financement === "CPF") return null;
  if (i.financement === "PERSONNEL") return "contrat";
  if (i.financement === "AUTRE" && i.typeStagiaire === "PARTICULIER") return "contrat";
  return "convention";
}
export const STATUTS_INSCRIPTION = ["INSCRIT", "EN_COURS", "TERMINEE", "ABANDON"] as const;
export const LIBELLES_STATUT_INSCRIPTION: Record<(typeof STATUTS_INSCRIPTION)[number], string> = {
  INSCRIT: "Inscrit",
  EN_COURS: "En formation",
  TERMINEE: "A terminé",
  ABANDON: "A abandonné",
};
export const MODALITES_SESSION = ["DISTANCIEL", "PRESENTIEL", "MIXTE"] as const;
export const LIBELLES_MODALITE: Record<(typeof MODALITES_SESSION)[number], string> = {
  DISTANCIEL: "À distance",
  PRESENTIEL: "En présentiel",
  MIXTE: "Mixte",
};

// Dates reçues en ISO (le formulaire convertit l'heure de Paris)
const dateIso = z.iso.datetime({ offset: true }).transform((v) => new Date(v));

// Lien de la classe virtuelle : vide, ou une adresse complète en https:// (jamais en clair sur http)
export { adresseVisioValide };
const lienVisioSchema = z
  .string()
  .trim()
  .max(500, "500 caractères au plus.")
  .refine((v) => v === "" || adresseVisioValide(v), "Une adresse complète en https://, par exemple https://meet.google.com/abc-defg-hij.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const sessionSchema = z
  .object({
    id: z.string().min(1).max(40).optional(),
    formationId: z.string().min(1).max(40),
    nom: z.string().trim().min(1, "Donnez un nom à la session.").max(200),
    debut: dateIso,
    fin: dateIso,
    modalite: z.enum(MODALITES_SESSION),
    lieu: texteFacultatif(300),
    dureeHeures: z.number().min(0).max(10000).nullable().optional(),
    formateurNom: texteFacultatif(200),
    // Comptes formateurs (FORMATEUR ou ADMIN) à qui la session est confiée : ils la voient et l'émargent dans /formateur
    formateursIds: z.array(z.string().min(1).max(40)).max(20, "20 formateurs au plus.").optional(),
    // Parmi eux, ceux qui organisent aussi la session (créneaux, affectations, salles)
    referentsIds: z.array(z.string().min(1).max(40)).max(20).optional(),
    // Convocation : horaires en texte libre, lien de la classe virtuelle (https seulement)
    horaires: texteFacultatif(300),
    lienVisio: lienVisioSchema,
    notes: texteFacultatif(4000),
  })
  .refine((s) => s.fin >= s.debut, { message: "La fin précède le début.", path: ["fin"] });

export type EntreeSession = z.input<typeof sessionSchema>;

export const inscriptionSchema = z.object({
  id: z.string().min(1).max(40),
  statut: z.enum(STATUTS_INSCRIPTION),
  financement: z.enum(FINANCEMENTS),
  numeroDossier: texteFacultatif(100),
  entreprise: texteFacultatif(200),
  entreeLe: dateIso.nullable().optional(),
  sortieLe: dateIso.nullable().optional(),
  motifSortie: texteFacultatif(500),
  besoinsAdaptation: texteFacultatif(2000),
  heuresRealisees: z.number().min(0).max(10000).nullable().optional(),
  // Convention et bilan pédagogique et financier : catégorie du stagiaire (vide : déduite du financement), tarif TTC en
  // centimes, entreprise signataire (SIRET, adresse, signataire)
  typeStagiaire: z.enum(TYPES_STAGIAIRE).nullable().optional(),
  tarifCentimes: z.number().int().min(0).max(100_000_000).nullable().optional(),
  entrepriseSiret: siretSchema,
  entrepriseAdresse: texteFacultatif(300),
  entrepriseContact: texteFacultatif(200),
});

export const creneauSchema = z
  .object({
    id: z.string().min(1).max(40).optional(),
    sessionId: z.string().min(1).max(40),
    debut: dateIso,
    fin: dateIso,
    intitule: texteFacultatif(200),
    evenementId: z.string().min(1).max(40).nullable().optional(),
    // Formateurs affectés (aucun : tous ceux de la session) et salles de réunion ; absents : inchangés
    formateursIds: z.array(z.string().min(1).max(40)).max(20, "20 formateurs au plus.").optional(),
    salles: sallesCreneauSchema.optional(),
  })
  .refine((c) => c.fin > c.debut, { message: "La fin doit suivre le début.", path: ["fin"] });

// Tracé de signature : chemin SVG (« M x y L x y … ») dans un cadre de 600 × 200, borné en taille
export const traceSignatureSchema = z
  .string()
  .min(10, "Signez dans le cadre.")
  .max(40000, "Signature trop longue.")
  .regex(/^[MLQCZ0-9 .,-]+$/i, "Signature illisible.");

// Signature d'un créneau par son lien ou son QR code, sans session
export const signerParLienSchema = z.object({
  jeton: z.string().min(1).max(80),
  email: z.string().trim().toLowerCase().max(200, "Adresse trop longue.").pipe(z.email("Indiquez une adresse e-mail valide.")),
  trace: traceSignatureSchema,
});

// Convention ou contrat à signer en ligne : à qui l'envoyer, puis les deux signatures
const nomSignataire = z.string().trim().min(2, "Indiquez le nom du signataire.").max(120, "Nom trop long.");
const qualiteSignataire = texteFacultatif(120).transform((v) => v ?? null);

export const demanderSignatureSchema = z.object({
  inscriptionId: z.string().min(1).max(40),
  nom: nomSignataire,
  qualite: qualiteSignataire,
  email: z.string().trim().toLowerCase().max(200, "Adresse trop longue.").pipe(z.email("Indiquez une adresse e-mail valide.")),
});

export const signerConventionSchema = z.object({
  jeton: z.string().min(1).max(80),
  nom: nomSignataire,
  qualite: qualiteSignataire,
  accord: z.literal(true, "Cochez la case pour donner votre accord."),
  trace: traceSignatureSchema,
});

export const contresignerSchema = z.object({ id: z.string().min(1).max(40), nom: nomSignataire, qualite: qualiteSignataire, trace: traceSignatureSchema });

export const signerSchema = z.object({ creneauId: z.string().min(1).max(40), trace: traceSignatureSchema });

// ---------- Réclamations et amélioration continue ----------

export const ORIGINES_RECLAMATION = ["stagiaire", "entreprise", "financeur", "formateur", "autre"] as const;
export const STATUTS_RECLAMATION = ["OUVERTE", "EN_COURS", "TRAITEE"] as const;
export const ORIGINES_AMELIORATION = ["reclamation", "satisfaction", "audit", "veille", "equipe"] as const;
export const STATUTS_AMELIORATION = ["A_FAIRE", "EN_COURS", "FAITE"] as const;

export const reclamationEleveSchema = z.object({
  sessionId: z.string().min(1).max(40).nullable().optional(),
  objet: z.string().trim().min(1, "Donnez un objet.").max(200),
  message: z.string().trim().min(10, "Décrivez la difficulté en quelques mots.").max(5000),
});

export const reclamationAdminSchema = reclamationEleveSchema.extend({
  origine: z.enum(ORIGINES_RECLAMATION),
  nom: z.string().trim().min(1, "Indiquez qui la fait.").max(200),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse invalide.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
});

export const traiterReclamationSchema = z.object({
  id: z.string().min(1).max(40),
  statut: z.enum(STATUTS_RECLAMATION),
  reponse: texteFacultatif(5000),
});

export const ameliorationSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  origine: z.enum(ORIGINES_AMELIORATION),
  description: z.string().trim().min(1, "Décrivez l’action.").max(2000),
  statut: z.enum(STATUTS_AMELIORATION),
  echeance: dateIso.nullable().optional(),
  reclamationId: z.string().min(1).max(40).nullable().optional(),
});

// ---------- Intervenants (indicateur 21) et journal de veille (indicateurs 23 à 25) ----------

// Lien vers une page web (source de veille, CV en ligne) : vide, ou une adresse complète en http(s)://, jamais un autre
// protocole (javascript:, data:)
const lienWebSchema = z
  .string()
  .trim()
  .max(500, "500 caractères au plus.")
  .refine((v) => {
    if (v === "") return true;
    try {
      const url = new URL(v);
      return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Une adresse complète, par exemple https://www.centre-inffo.fr.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const profilIntervenantSchema = z.object({
  userId: z.string().min(1).max(40),
  domaines: texteFacultatif(2000),
  diplomes: texteFacultatif(2000),
  experience: texteFacultatif(3000),
  formation: texteFacultatif(2000),
  lienCv: lienWebSchema,
});

export const evaluationIntervenantSchema = z.object({
  intervenantId: z.string().min(1).max(40),
  date: dateIso,
  constat: z.string().trim().min(1, "Notez ce que l’évaluation a montré.").max(3000, "3000 caractères au plus."),
});

// ---------- Développement des compétences de l'équipe (indicateur 22) ----------

export const STATUTS_PERSONNEL = ["SALARIE", "DIRIGEANT", "EXTERIEUR"] as const;
export const TYPES_DEVELOPPEMENT = ["ENTRETIEN_PARCOURS", "ETAT_DES_LIEUX", "FORMATION", "PRATIQUES", "AUTRE"] as const;
// Types qui sont des entretiens de parcours professionnel (l'état des lieux en est un) : compte rendu remis au salarié
export const ENTRETIENS = ["ENTRETIEN_PARCOURS", "ETAT_DES_LIEUX"] as const;

// Place d'un membre de l'équipe dans l'organisme ; la date d'embauche, gardée quel que soit le statut, ne compte que pour
// un salarié
export const statutPersonnelSchema = z.object({
  userId: z.string().min(1).max(40),
  statut: z.enum(STATUTS_PERSONNEL).nullable(),
  embaucheLe: dateIso.nullable(),
});

export const actionDeveloppementSchema = z
  .object({
    id: z.string().min(1).max(40).optional(),
    personneId: z.string().min(1).max(40),
    type: z.enum(TYPES_DEVELOPPEMENT),
    date: dateIso,
    intitule: z.string().trim().min(1, "Indiquez de quoi il s’agit.").max(200, "200 caractères au plus."),
    detail: texteFacultatif(3000),
    lien: lienWebSchema,
    compteRenduRemis: z.boolean().default(false),
  })
  .transform((v) => ({ ...v, compteRenduRemis: (ENTRETIENS as readonly string[]).includes(v.type) ? v.compteRenduRemis : false }));

export const TYPES_VEILLE = ["REGLEMENTAIRE", "METIERS", "PEDAGOGIQUE"] as const;

export const veilleSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  type: z.enum(TYPES_VEILLE),
  date: dateIso,
  source: z.string().trim().min(1, "Indiquez la source.").max(200, "200 caractères au plus."),
  lien: lienWebSchema,
  retenu: z.string().trim().min(1, "Notez ce que vous en retenez.").max(3000, "3000 caractères au plus."),
  suite: texteFacultatif(2000),
  // Crée une action d'amélioration (origine « veille ») à partir de la suite donnée, si l'entrée n'en a pas déjà une
  creerAction: z.boolean().default(false),
});
