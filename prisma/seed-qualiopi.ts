// Données de démonstration du pack Qualiopi (bases lms_dev, lms_qualiopi ou lunedy_demo seulement) : un organisme fictif, ses textes, les quatre
// questionnaires communs, une formation à fiche publique, une session terminée de 8 stagiaires (réponses, temps passé,
// émargements signés, une sortie en abandon) et une session en cours où l'élève de test est inscrit, deux réclamations
// et le registre d'amélioration, puis les épreuves de certification avec jury (une grille d'exemple, un juré, une
// épreuve par session et des passages dans tous les états). Efface d'abord toutes les données Qualiopi de la base
// (sessions, grilles, questionnaires, réclamations, actions d'amélioration) : relancé, il rend la même démo. Aléatoire à
// graine fixe : mêmes chiffres à chaque fois ; les dates des passages du jury suivent le jour du lancement.
// Usage :
//   pnpm exec tsx prisma/seed-qualiopi.ts          tout recréer
//   pnpm exec tsx prisma/seed-qualiopi.ts --jury   ajouter (ou remettre à neuf) seulement les données du jury, sur une
//                                                  démo déjà semée, sans rien effacer d'autre
// N'importe que des modules sans `server-only` (calcul, instantané et empreintes du jury, heure de Paris).
import { createHash, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";
import type { Financement, MomentReponse, StatutInscription, StatutPassage } from "../generated/prisma/enums";
import { dateParis, partiesParis } from "../lib/heure-paris";
import { modelesQuestionnaires } from "../lib/qualiopi/modeles";
import { calculerGrille, type ValeurNote } from "../lib/qualiopi/jury/calcul";
import { empreinteContenu, empreinteSignatureJury } from "../lib/qualiopi/jury/empreintes";
import { baremeInstantane, instantaneDepuisGrille, SELECTION_GRILLE_SOURCE } from "../lib/qualiopi/jury/instantane";
import type { QuestionQuestionnaire } from "../lib/validations/qualiopi";

config({ path: ".env.local", override: true });
const url = process.env.DATABASE_URL?.trim() ?? "";
if (!/\/(lms_dev|lms_qualiopi|lunedy_demo)(\?|$)/.test(url)) {
  console.error("seed-qualiopi refuse de tourner hors des bases lms_dev, lms_qualiopi et lunedy_demo.");
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

// Aléatoire à graine fixe (mulberry32)
let graine = 20261114;
function hasard() {
  graine = (graine + 0x6d2b79f5) | 0;
  let t = graine;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (min: number, max: number) => min + Math.floor(hasard() * (max - min + 1));
const jour = (base: Date, jours: number, heure = 9, minute = 0) => {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + jours);
  d.setUTCHours(heure - 1, minute, 0, 0); // heure de Paris en hiver (UTC+1)
  return d;
};
const jourDate = (d: Date) => new Date(d.toISOString().slice(0, 10));

// Tracé de signature fictif : une boucle et une barre, variée par stagiaire
function trace(n: number) {
  const a = 40 + (n % 5) * 12;
  const b = 90 + (n % 3) * 15;
  return `M ${a} ${b} C ${a + 40} 40 ${a + 90} 160 ${a + 140} ${b} S ${a + 230} 50 ${a + 300} ${b + 10} M ${a + 60} ${b + 30} L ${a + 260} ${b + 22}`;
}
// Signature d'un formateur (même empreinte que `empreinteFormateur`, lib/qualiopi/emargement.ts)
function signatureFormateur(creneauId: string, userId: string, nomSigne: string, signeLe: Date) {
  const t = trace(99);
  const ip = "192.0.2.99";
  const ua = "Mozilla/5.0 (démonstration)";
  const e = createHash("sha256").update(["formateur", creneauId, userId, nomSigne, t, signeLe.toISOString(), ip, ua, ""].join("|")).digest("hex");
  return { creneauId, userId, nomSigne, trace: t, signeLe, ip, userAgent: ua, empreinte: e };
}
const empreinte = (creneauId: string, inscriptionId: string, t: string, signeLe: Date, ip: string, ua: string) =>
  createHash("sha256").update([creneauId, inscriptionId, t, signeLe.toISOString(), ip, ua].join("|")).digest("hex");

// Réponses fictives cohérentes avec les questions (meilleures à la sortie qu'à l'entrée)
const TEXTES: Record<string, string[]> = {
  objectifs: ["Mieux accueillir les nouveaux dans mon équipe.", "Gagner du temps sur la saisie entre nos outils.", "Savoir transmettre mon métier."],
  contexte: [
    "Assistante de direction dans un cabinet de 12 personnes.",
    "Gérant d’une petite agence de communication.",
    "Chargée de projet dans une association.",
  ],
  adaptation: ["", "", "Je suis malentendant : des sous-titres ou un support écrit m’aident beaucoup.", ""],
  defaut: ["Très clair, merci.", "Les exercices pratiques étaient le plus utile.", "J’aurais aimé un peu plus de temps sur les cas réels.", ""],
};
function repondre(questions: QuestionQuestionnaire[], niveau: number, n: number) {
  const reponses: Record<string, number | number[] | string> = {};
  for (const q of questions) {
    if (q.type === "echelle") reponses[q.id] = Math.max(1, Math.min(5, niveau + (hasard() < 0.3 ? -1 : 0) + (hasard() < 0.2 ? 1 : 0)));
    else if (q.type === "texte") {
      const choix = TEXTES[q.id] ?? TEXTES.defaut;
      const t = choix[n % choix.length];
      if (t || q.obligatoire) reponses[q.id] = t || "Rien à signaler.";
    } else {
      const juste = q.bonnes.length > 0 && hasard() < niveau / 5;
      if (q.multiple) reponses[q.id] = juste ? q.bonnes : [entre(0, q.options.length - 1)];
      else reponses[q.id] = juste ? q.bonnes[0] : entre(0, q.options.length - 1);
    }
  }
  return reponses;
}
function score(questions: QuestionQuestionnaire[], r: Record<string, number | number[] | string>) {
  const notees = questions.filter((q): q is Extract<QuestionQuestionnaire, { type: "choix" }> => q.type === "choix" && q.bonnes.length > 0);
  if (!notees.length) return null;
  const justes = notees.filter((q) => {
    const v = r[q.id];
    const c = new Set(Array.isArray(v) ? v : typeof v === "number" ? [v] : []);
    return c.size === q.bonnes.length && q.bonnes.every((b) => c.has(b));
  }).length;
  return Math.round((justes / notees.length) * 1000) / 10;
}
function note(questions: QuestionQuestionnaire[], r: Record<string, number | number[] | string>) {
  const v = questions
    .filter((q) => q.type === "echelle")
    .map((q) => r[q.id])
    .filter((x): x is number => typeof x === "number");
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

const LIVRET = `## Bienvenue

Vous suivez une formation à distance de **14 heures**, à votre rythme, avec deux classes virtuelles en direct.

- **Plateforme** : vos leçons, vos questionnaires et vos émargements sont dans « Mon parcours ».
- **Assiduité** : le temps passé sur les leçons est relevé automatiquement ; il sert à établir votre certificat de réalisation.
- **Classes virtuelles** : vous signez la feuille d’émargement en ligne pendant chaque séance.
- **Besoin d’aide** : écrivez à votre référente pédagogique ; une difficulté peut aussi se signaler depuis la page « Aide ».
- **Situation de handicap** : notre référente handicap étudie avec vous les adaptations possibles, avant et pendant la formation.`;

const REGLEMENT = `## Règlement intérieur

1. Le présent règlement s’applique à toute personne inscrite à une action de formation de l’organisme (articles L6352-3 et suivants du Code du travail).
2. Le stagiaire suit la formation avec assiduité et signe les feuilles d’émargement des séances en direct.
3. Le stagiaire respecte les autres participants et l’équipe pédagogique, y compris dans les échanges en ligne.
4. Les supports de formation sont réservés à un usage personnel et ne peuvent être diffusés.
5. Tout manquement peut faire l’objet d’une sanction, après que le stagiaire a été informé des griefs et entendu.
6. Les réclamations se déposent depuis la plateforme ; une réponse est apportée sous 15 jours.`;

const PRENOMS = ["Jeanne Martin", "Karim Benali", "Élodie Lefèvre", "Thomas Nguyen", "Sarah Cohen", "Mathieu Garnier", "Inès Belkacem", "Paul Fontaine"];
const ENTREPRISES = ["Atelier Martin SARL", null, "Cabinet Lefèvre", "Nguyen Conseil", null, "Garnier Transports", "Association Horizon", null];
const FINANCEMENTS: Financement[] = ["CPF", "PERSONNEL", "OPCO", "OPCO", "CPF", "ENTREPRISE", "OPCO", "CPF"];
// Coordonnées fictives des entreprises signataires (SIRET de forme valide, sans existence réelle)
const ENTREPRISES_DETAIL: Record<string, { siret: string; adresse: string; contact: string }> = {
  "Atelier Martin SARL": { siret: "90000000000011", adresse: "12 rue des Artisans, 69003 Lyon", contact: "Claire Martin, gérante" },
  "Cabinet Lefèvre": { siret: "90000000000029", adresse: "4 place du Marché, 35000 Rennes", contact: "Hugo Lefèvre, associé" },
  "Nguyen Conseil": { siret: "90000000000037", adresse: "8 avenue Foch, 75116 Paris", contact: "Thomas Nguyen, président" },
  "Garnier Transports": { siret: "90000000000045", adresse: "Zone d’activité du Port, 44000 Nantes", contact: "Anne Garnier, responsable RH" },
  "Association Horizon": { siret: "90000000000052", adresse: "21 boulevard Victor-Hugo, 06000 Nice", contact: "Marc Dubois, directeur" },
};
// Tarif de la démo : celui de la fiche publique (1 200 € par stagiaire)
const TARIF_CENTIMES = 120_000;
const HORAIRES = "Classes virtuelles de 14 h à 16 h ; leçons en ligne à votre rythme";
const LIEN_VISIO = "https://meet.google.com/abc-defg-hij";
const SESSION_OCTOBRE = "Session d’octobre 2026";
const SESSION_EN_COURS = "Session en classe virtuelle";
const EMAIL_FORMATRICE = "lucie.morel@qualiopi-demo.invalid";

// ---------- Épreuves de certification avec jury ----------
// Grille d'exemple au texte neutre, écrit pour la démo (certification et certificateur fictifs). Identifiants fixes :
// relancer le seed (même en --jury) remplace exactement ces données-là.
const JURE = { nom: "Marc Leroy", email: "marc.leroy@qualiopi-demo.invalid" };
const GRILLE_DEMO = "demo-jury-grille";
const EPREUVE_OCTOBRE = "demo-jury-epreuve-octobre";
const EPREUVE_A_VENIR = "demo-jury-epreuve-novembre";
const COMPETENCES_DEMO: { code: string; intitule: string; criteres: [string, string, string] }[] = [
  {
    code: "C1",
    intitule: "Analyser le besoin et cadrer l’action de formation",
    criteres: [
      "Le besoin des participants est décrit avec précision.",
      "Les objectifs sont concrets et vérifiables.",
      "Les contraintes (durée, matériel, accessibilité) sont identifiées.",
    ],
  },
  {
    code: "C2",
    intitule: "Concevoir le déroulé et les supports",
    criteres: [
      "Le déroulé alterne apports et mises en pratique.",
      "Les supports sont clairs et adaptés au public.",
      "Les difficultés prévisibles sont anticipées.",
    ],
  },
  {
    code: "C3",
    intitule: "Animer une séquence devant un groupe",
    criteres: ["Les consignes sont comprises du premier coup.", "Chaque participant prend part aux échanges.", "Le temps prévu est respecté."],
  },
  {
    code: "C4",
    intitule: "Évaluer les acquis",
    criteres: ["Les critères d’évaluation sont annoncés.", "Chaque objectif est vérifié par un exercice.", "Un retour utile est donné à chaque participant."],
  },
  {
    code: "C5",
    intitule: "Faire le bilan et améliorer l’action",
    criteres: [
      "Le bilan s’appuie sur des éléments recueillis pendant la séquence.",
      "Les points à corriger sont nommés.",
      "Une amélioration datée est proposée.",
    ],
  },
];

// Scénarios des passages de l'épreuve d'octobre, dans l'ordre des inscriptions non abandonnées (Jeanne, Élodie, Thomas,
// Sarah, Mathieu, Inès, Paul avec le seed complet). Notes par compétence, dans l'ordre des critères (null : pas notée).
type Scenario = "valide_signe" | "non_valide" | "en_cours" | "absent" | "planifie" | "reporte" | "a_planifier";
const SCENARIOS: Scenario[] = ["valide_signe", "non_valide", "en_cours", "absent", "planifie", "reporte", "a_planifier"];
const NOTES_DEMO: Partial<Record<Scenario, (ValeurNote | null)[][]>> = {
  valide_signe: [
    [2, 2, 1],
    [2, 1, 2],
    [2, 2, 2],
    [1, 2, 1],
    [2, 1, 2],
  ],
  non_valide: [
    [2, 1, 1],
    [1, 1, 0],
    [2, 1, 2],
    [1, 0, 1],
    [2, 1, 1],
  ],
  // Notation commencée par le juré : deux compétences et demie
  en_cours: [
    [2, 1, 2],
    [1, 2, null],
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ],
};
const AUTO_EVALUATIONS: Partial<Record<Scenario, ValeurNote[][]>> = {
  valide_signe: [
    [2, 1, 1],
    [2, 2, 1],
    [2, 2, 2],
    [1, 1, 1],
    [2, 1, 1],
  ],
  en_cours: [
    [2, 2, 2],
    [2, 1, 1],
    [2, 2, 1],
    [1, 1, 0],
    [1, 2, 1],
  ],
};
const OBSERVATIONS_DEMO: Partial<Record<Scenario, Record<string, string>>> = {
  valide_signe: {
    "0-0": "Besoin présenté à partir d’entretiens avec trois participants.",
    "0-2": "Contraintes repérées, l’accessibilité reste à préciser.",
    "2-0": "Consignes claires, comprises de tous.",
    "3-0": "Critères annoncés dès le début de la séquence.",
    "3-2": "Retours utiles, un participant n’en a pas reçu.",
    "4-1": "Points à corriger nommés avec précision.",
  },
  non_valide: {
    "1-0": "Déroulé fait d’apports seulement, sans mise en pratique.",
    "1-2": "Aucune difficulté anticipée.",
    "3-0": "Critères donnés après l’exercice.",
    "3-1": "Un objectif sur trois n’est pas vérifié.",
    "2-2": "Temps prévu respecté.",
  },
};
const SYNTHESES_DEMO: Partial<Record<Scenario, string>> = {
  valide_signe: "Séquence claire et bien rythmée. Bonne maîtrise de l’animation et de l’évaluation ; le bilan mérite d’être approfondi.",
  non_valide:
    "Besoin pertinent et animation vivante. La conception du déroulé et l’évaluation des acquis manquent de méthode : à retravailler avant une nouvelle présentation.",
};

async function main() {
  if (process.argv.includes("--jury")) {
    await juryUniquement();
    return;
  }

  // 1. Ménage des données Qualiopi (les épreuves partent avec leurs sessions, puis les grilles qu'elles retenaient)
  await prisma.$transaction([
    prisma.entreeVeille.deleteMany({}),
    prisma.actionAmelioration.deleteMany({}),
    prisma.reclamation.deleteMany({}),
    prisma.sessionFormation.deleteMany({}),
    prisma.grilleEvaluation.deleteMany({}),
    prisma.questionnaire.deleteMany({}),
    prisma.tempsLecon.deleteMany({}),
  ]);
  await prisma.user.deleteMany({ where: { email: { endsWith: "@qualiopi-demo.invalid" } } });

  // 2. Organisme et textes
  const organisme = {
    raisonSociale: "Formations Exemple SAS",
    siret: "12345678900011",
    nda: "11755555575",
    adresse: "12 rue de l’Exemple",
    codePostal: "75011",
    ville: "Paris",
    representantNom: "Camille Durand",
    representantQualite: "Présidente",
    certificatQualiopi: "Certificat fictif n° 0000, catégorie actions de formation",
    referentPedagogique: { nom: "Lucie Morel", email: "pedagogie@exemple.invalid" },
    referentAdministratif: { nom: "Hugo Petit", email: "administratif@exemple.invalid" },
    referentHandicap: { nom: "Nora Haddad", email: "handicap@exemple.invalid" },
    telephone: "01 00 00 00 00",
    email: "contact@exemple.invalid",
    mentionTva: "exoneration",
    conditionsReglement:
      "Paiement à réception de facture, à 30 jours, par virement. Pour un particulier : rien avant la fin du délai de rétractation, 30 % au plus ensuite, le solde à la fin de la formation.",
    mediateur: "Médiateur fictif de la consommation, exemple.invalid",
  };
  await prisma.reglages.upsert({
    where: { id: "unique" },
    update: { organisme, livretMd: LIVRET, reglementMd: REGLEMENT, indicateursPublics: true },
    create: { id: "unique", organisme, livretMd: LIVRET, reglementMd: REGLEMENT, indicateursPublics: true },
  });

  // 3. Questionnaires communs (modèles)
  const questionnaires = new Map<string, { id: string; questions: QuestionQuestionnaire[] }>();
  for (const m of modelesQuestionnaires()) {
    const q = await prisma.questionnaire.create({
      data: { type: m.type, titre: m.titre, introduction: m.introduction ?? null, questions: m.questions, actif: true },
    });
    questionnaires.set(m.type, { id: q.id, questions: m.questions });
  }

  // 4. Formation de démonstration : titre de vitrine et fiche publique
  const formation = await prisma.formation.findUniqueOrThrow({
    where: { slug: "demonstration" },
    select: {
      id: true,
      tags: { select: { id: true } },
      modules: { select: { lecons: { where: { statut: "PUBLIEE", type: { not: "JALON" } }, select: { id: true } } } },
    },
  });
  await prisma.formation.update({
    where: { id: formation.id },
    data: {
      titre: "Accueillir et former un nouveau collègue",
      sousTitre: "Formation à distance de 14 heures, avec deux classes virtuelles.",
      fiche: {
        publique: true,
        objectifs:
          "- Préparer l’arrivée d’un nouveau collègue\n- Transmettre un geste métier étape par étape\n- Vérifier que la consigne est comprise\n- Faire le point à la fin de la première semaine",
        prerequis: "Utiliser un ordinateur et un navigateur au quotidien. Aucune expérience de formateur demandée.",
        publicVise: "Salariés et responsables d’équipe qui accueillent de nouveaux collègues.",
        dureeHeures: 14,
        modalite: "mixte",
        delaiAcces: "Entrée possible chaque mois ; inscription au plus tard 11 jours ouvrés avant le début pour un financement CPF.",
        tarif: "1 200 € net de taxe par stagiaire (organisme non assujetti à la TVA).",
        methodes: "Vidéos courtes, exercices pratiques corrigés, quiz, deux classes virtuelles de 2 heures et un accompagnement par écrit.",
        modalitesEvaluation: "Évaluation des acquis à l’entrée et à la sortie, quiz à chaque module, mise en situation rendue et corrigée.",
        accessibilite: "Formation accessible aux personnes en situation de handicap : contactez notre référente handicap pour étudier les adaptations.",
      },
    },
  });
  const lecons = formation.modules.flatMap((m) => m.lecons.map((l) => l.id));
  const tagId = formation.tags[0]?.id;
  if (!tagId) throw new Error("La formation de démonstration n’ouvre aucun groupe d’accès.");

  // 5. Stagiaires fictifs (adresses en .invalid : aucun e-mail ne leur part)
  const stagiaires = [];
  for (const [i, nom] of PRENOMS.entries()) {
    const email = `${nom.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, ".")}@qualiopi-demo.invalid`;
    const user = await prisma.user.create({ data: { id: randomUUID(), name: nom, email, emailVerified: true } });
    await prisma.acces.create({
      data: { userId: user.id, tagId, origine: "MANUEL", reference: `qualiopi-demo:${user.id}`, debut: jour(new Date("2026-09-01"), 0) },
    });
    stagiaires.push({ user, i });
  }

  // Formatrice de la démo : compte FORMATEUR, à qui les sessions sont confiées (espace /formateur)
  const formatrice = await prisma.user.create({
    data: { id: randomUUID(), name: "Lucie Morel", email: EMAIL_FORMATRICE, emailVerified: true, role: "FORMATEUR" },
  });
  // Son profil de compétences et un point d'évaluation (indicateur 21) ; la satisfaction se calcule sur ses sessions
  await prisma.profilIntervenant.create({
    data: {
      userId: formatrice.id,
      domaines: "Accueil, tutorat et formation interne en entreprise",
      diplomes: "Master en ressources humaines, 2014 ; titre de formatrice professionnelle d’adultes, 2019",
      experience: "Dix ans de conseil en organisation, dont six en formation interne ; environ 150 heures de formation par an, en classe virtuelle surtout",
      formation: "Animer une classe virtuelle engageante, 2025 ; accessibilité des contenus numériques, 2026",
    },
  });
  await prisma.evaluationIntervenant.create({
    data: {
      intervenantId: formatrice.id,
      date: new Date("2026-10-08T10:00:00Z"),
      constat:
        "Observation d’une classe virtuelle : rythme et exemples adaptés, consignes claires. À travailler : laisser plus de temps aux questions en fin de séance.",
      auteur: "responsable pédagogique",
    },
  });

  // Session de mars 2025, terminée : de quoi remplir le bilan pédagogique et financier de l'exercice 2025
  const debutA = new Date("2025-03-03T00:00:00Z");
  const sessionA = await prisma.sessionFormation.create({
    data: {
      formationId: formation.id,
      nom: "Session de mars 2025",
      debut: jour(debutA, 0, 9),
      fin: jour(debutA, 25, 18),
      modalite: "MIXTE",
      lieu: "À distance (classes virtuelles sur Google Meet)",
      horaires: HORAIRES,
      dureeHeures: 14,
      formateurNom: "Lucie Morel",
      formateurs: { create: { userId: formatrice.id, droit: "REFERENT" } },
    },
  });
  for (const { user, i } of stagiaires.slice(0, 5)) {
    const ent = ENTREPRISES[i];
    await prisma.inscription.create({
      data: {
        sessionId: sessionA.id,
        userId: user.id,
        statut: "TERMINEE",
        financement: FINANCEMENTS[i],
        entreprise: ent,
        entrepriseSiret: ent ? ENTREPRISES_DETAIL[ent]?.siret : null,
        entrepriseAdresse: ent ? ENTREPRISES_DETAIL[ent]?.adresse : null,
        entrepriseContact: ent ? ENTREPRISES_DETAIL[ent]?.contact : null,
        tarifCentimes: TARIF_CENTIMES,
        typeStagiaire: FINANCEMENTS[i] === "OPCO" || FINANCEMENTS[i] === "ENTREPRISE" ? "SALARIE" : "PARTICULIER",
        entreeLe: jour(debutA, 0, 9),
        sortieLe: jour(debutA, 25, 18),
        heuresRealisees: 14,
        reglementAccepteLe: jour(debutA, -2, 10),
        conventionEditeeLe: jour(debutA, -10, 10),
        convocationEnvoyeeLe: jour(debutA, -7, 10),
      },
    });
  }

  // 6. Session terminée (octobre 2026)
  const debutT = new Date("2026-10-05T00:00:00Z");
  const sessionT = await prisma.sessionFormation.create({
    data: {
      formationId: formation.id,
      nom: SESSION_OCTOBRE,
      debut: jour(debutT, 0, 9),
      fin: jour(debutT, 25, 18),
      modalite: "MIXTE",
      lieu: "À distance (classes virtuelles sur Google Meet)",
      horaires: HORAIRES,
      lienVisio: LIEN_VISIO,
      dureeHeures: 14,
      formateurNom: "Lucie Morel",
      formateurs: { create: { userId: formatrice.id, droit: "REFERENT" } },
    },
  });
  const creneauxT = [];
  for (const [k, j] of [8, 22].entries()) {
    const creneau = await prisma.creneauEmargement.create({
      data: { sessionId: sessionT.id, debut: jour(debutT, j, 14), fin: jour(debutT, j, 16), intitule: `Classe virtuelle ${k + 1}` },
    });
    await prisma.signatureFormateurCreneau.create({ data: signatureFormateur(creneau.id, formatrice.id, "Lucie Morel", jour(debutT, j, 16, 5)) });
    creneauxT.push(creneau);
  }
  const statuts: StatutInscription[] = ["TERMINEE", "ABANDON", "TERMINEE", "TERMINEE", "TERMINEE", "TERMINEE", "TERMINEE", "TERMINEE"];
  for (const { user, i } of stagiaires) {
    const statut = statuts[i];
    const abandon = statut === "ABANDON";
    const entreeLe = jour(debutT, 0, 9);
    const sortieLe = abandon ? jour(debutT, 9, 18) : jour(debutT, 25, 18);
    const ins = await prisma.inscription.create({
      data: {
        sessionId: sessionT.id,
        userId: user.id,
        statut,
        financement: FINANCEMENTS[i],
        numeroDossier: FINANCEMENTS[i] === "CPF" ? `CPF-2026-${1000 + i}` : FINANCEMENTS[i] === "OPCO" ? `OPCO-${48200 + i}` : null,
        entreprise: ENTREPRISES[i],
        entrepriseSiret: ENTREPRISES[i] ? ENTREPRISES_DETAIL[ENTREPRISES[i]!]?.siret : null,
        entrepriseAdresse: ENTREPRISES[i] ? ENTREPRISES_DETAIL[ENTREPRISES[i]!]?.adresse : null,
        entrepriseContact: ENTREPRISES[i] ? ENTREPRISES_DETAIL[ENTREPRISES[i]!]?.contact : null,
        tarifCentimes: TARIF_CENTIMES,
        // Une catégorie laissée vide (déduite du financement) pour montrer la règle du bilan
        typeStagiaire: i === 7 ? null : FINANCEMENTS[i] === "OPCO" || FINANCEMENTS[i] === "ENTREPRISE" ? "SALARIE" : "PARTICULIER",
        conventionEditeeLe: jour(debutT, -10, 10),
        convocationEnvoyeeLe: jour(debutT, -7, 10),
        entreeLe,
        sortieLe,
        motifSortie: abandon ? "Changement de poste, reprise prévue sur une prochaine session." : null,
        besoinsAdaptation: i === 2 ? "Malentendant : supports écrits et sous-titres." : null,
        reglementAccepteLe: jour(debutT, -2, 10),
      },
    });
    const niveau = entre(4, 5);
    const ajout = async (type: string, moment: MomentReponse, quand: Date, niv: number) => {
      const q = questionnaires.get(type)!;
      const r = repondre(q.questions, niv, i);
      await prisma.reponseQuestionnaire.create({
        data: {
          questionnaireId: q.id,
          inscriptionId: ins.id,
          moment,
          reponses: r,
          score: type === "EVALUATION" ? score(q.questions, r) : null,
          note: type.startsWith("SATISFACTION") ? note(q.questions, r) : null,
          createdAt: quand,
        },
      });
    };
    await ajout("BESOINS", "UNIQUE", jour(debutT, -3, 11), 3);
    await ajout("EVALUATION", "ENTREE", jour(debutT, 0, 10), 2);
    // Temps passé : quelques séances par semaine, plus courtes pour l'abandon
    const jours = abandon ? [1, 3, 6] : [1, 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 24];
    for (const [k, j] of jours.entries()) {
      const leconId = lecons[k % lecons.length];
      await prisma.tempsLecon.upsert({
        where: { userId_leconId_jour: { userId: user.id, leconId, jour: jourDate(jour(debutT, j)) } },
        update: { secondes: { increment: entre(1800, 3600) } },
        create: { userId: user.id, leconId, jour: jourDate(jour(debutT, j)), secondes: entre(1800, 3600) },
      });
    }
    if (!abandon) {
      for (const leconId of lecons) {
        await prisma.progression.upsert({
          where: { userId_leconId: { userId: user.id, leconId } },
          update: { statut: "TERMINEE", termineeLe: jour(debutT, 24) },
          create: { userId: user.id, leconId, statut: "TERMINEE", termineeLe: jour(debutT, 24) },
        });
      }
      await ajout("EVALUATION", "SORTIE", jour(debutT, 25, 11), niveau);
      if (i !== 7) await ajout("SATISFACTION_CHAUD", "UNIQUE", jour(debutT, 25, 12), niveau);
    }
    for (const c of creneauxT) {
      if (abandon && c === creneauxT[1]) continue;
      if (i === 5 && c === creneauxT[0]) {
        await prisma.absenceCreneau.create({
          data: { creneauId: c.id, inscriptionId: ins.id, justifiee: true, motif: "Arrêt de travail transmis", noteParId: formatrice.id, noteLe: c.fin },
        });
        continue;
      }
      const signeLe = new Date(c.debut.getTime() + entre(2, 20) * 60_000);
      const t = trace(i);
      const ua = "Mozilla/5.0 (démonstration)";
      const ip = `192.0.2.${10 + i}`;
      await prisma.signatureEmargement.create({
        data: { creneauId: c.id, inscriptionId: ins.id, trace: t, ip, userAgent: ua, signeLe, empreinte: empreinte(c.id, ins.id, t, signeLe, ip, ua) },
      });
    }
  }

  // 7. Session en cours, commencée il y a deux semaines quel que soit le jour de l'amorçage : l'élève de test, avec un
  // créneau ouvert maintenant pour essayer l'émargement
  const debutC = new Date(`${new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)}T00:00:00Z`);
  const sessionC = await prisma.sessionFormation.create({
    data: {
      formationId: formation.id,
      nom: SESSION_EN_COURS,
      debut: jour(debutC, 0, 9),
      fin: jour(debutC, 26, 18),
      modalite: "MIXTE",
      lieu: "À distance (classes virtuelles sur Google Meet)",
      horaires: HORAIRES,
      lienVisio: LIEN_VISIO,
      dureeHeures: 14,
      formateurNom: "Lucie Morel",
      formateurs: { create: { userId: formatrice.id, droit: "REFERENT" } },
    },
  });
  const maintenant = new Date();
  await prisma.creneauEmargement.create({
    data: {
      sessionId: sessionC.id,
      debut: new Date(maintenant.getTime() - 30 * 60_000),
      fin: new Date(maintenant.getTime() + 90 * 60_000),
      intitule: "Classe virtuelle 1",
    },
  });
  await prisma.creneauEmargement.create({
    data: { sessionId: sessionC.id, debut: jour(debutC, 17, 14), fin: jour(debutC, 17, 16), intitule: "Classe virtuelle 2" },
  });
  const eleve = await prisma.user.findUnique({ where: { email: "eleve@demo.invalid" }, select: { id: true } });
  if (eleve) {
    const actif = await prisma.acces.findFirst({ where: { userId: eleve.id, tagId, retireLe: null } });
    if (!actif) await prisma.acces.create({ data: { userId: eleve.id, tagId, origine: "MANUEL", reference: `qualiopi-demo:${eleve.id}`, debut: new Date() } });
    await prisma.inscription.create({
      data: {
        sessionId: sessionC.id,
        userId: eleve.id,
        financement: "CPF",
        numeroDossier: "CPF-2026-2001",
        tarifCentimes: TARIF_CENTIMES,
        typeStagiaire: "PARTICULIER",
      },
    });
  }

  // 8. Réclamations et amélioration continue
  const karim = stagiaires[1];
  const r1 = await prisma.reclamation.create({
    data: {
      userId: karim.user.id,
      sessionId: sessionT.id,
      origine: "stagiaire",
      nom: karim.user.name,
      objet: "Son de la classe virtuelle",
      message: "Pendant la première classe virtuelle, le son coupait toutes les deux minutes et je n’ai pas suivi la fin.",
      statut: "TRAITEE",
      reponse: "Merci de nous l’avoir signalé. La séance est rediffusée dans la leçon « Classe virtuelle 1 », et nous utilisons désormais un micro filaire.",
      traiteeLe: jour(debutT, 10, 12),
      createdAt: jour(debutT, 8, 17),
    },
  });
  await prisma.reclamation.create({
    data: {
      origine: "entreprise",
      nom: "Garnier Transports (ressources humaines)",
      email: "rh@exemple.invalid",
      sessionId: sessionT.id,
      objet: "Convocation reçue tardivement",
      message: "La convocation de notre salarié est arrivée deux jours avant le début de la session.",
      statut: "EN_COURS",
      createdAt: jour(debutT, 2, 9),
    },
  });
  await prisma.actionAmelioration.create({
    data: {
      origine: "reclamation",
      reclamationId: r1.id,
      description: "Tester le son avant chaque classe virtuelle et passer à un micro filaire.",
      statut: "FAITE",
      echeance: jour(debutT, 15),
      realiseeLe: jour(debutT, 12),
    },
  });
  await prisma.actionAmelioration.create({
    data: {
      origine: "satisfaction",
      description: "Ajouter un cas réel par module, demandé dans les questionnaires de satisfaction d’octobre.",
      statut: "EN_COURS",
      echeance: jour(debutC, 30),
    },
  });
  const actionVeille = await prisma.actionAmelioration.create({
    data: {
      origine: "veille",
      description: "Mettre à jour le livret d’accueil pour le référentiel en vigueur au 1er novembre 2026.",
      statut: "A_FAIRE",
      echeance: jour(debutC, 20),
    },
  });

  // Journal de veille (indicateurs 23 à 25) : une entrée par type au moins, chacune dit ce qu'elle change
  await prisma.entreeVeille.createMany({
    data: [
      {
        type: "REGLEMENTAIRE",
        date: new Date("2026-10-30T10:00:00Z"),
        source: "Lettre d’information juridique de la formation professionnelle",
        retenu:
          "Le référentiel national qualité passe à 33 indicateurs au 1er novembre 2026 ; le suivi des formations à distance doit être vérifié, pas seulement prévu.",
        suite: "Mettre à jour le livret d’accueil pour le référentiel en vigueur au 1er novembre 2026.",
        ameliorationId: actionVeille.id,
      },
      {
        type: "METIERS",
        date: new Date("2026-09-15T10:00:00Z"),
        source: "Fiches métiers et offres d’emploi d’assistant administratif",
        retenu: "Les offres citent de plus en plus l’usage d’outils d’IA générative et la relecture de ce qu’ils produisent.",
        suite: "Ajouter un exercice de relecture critique d’un texte produit par une IA dans le module 3.",
      },
      {
        type: "PEDAGOGIQUE",
        date: new Date("2026-10-20T10:00:00Z"),
        source: "Webinaire sur l’animation des classes virtuelles",
        retenu: "Un sondage en direct toutes les vingt minutes environ garde l’attention des participants.",
        suite: "Prévoir deux sondages par classe virtuelle de deux heures.",
      },
      {
        type: "PEDAGOGIQUE",
        date: new Date("2026-08-28T10:00:00Z"),
        source: "Article sur les sous-titres automatiques des vidéos de formation",
        retenu: "Les sous-titres générés automatiquement restent à relire pour les termes techniques.",
      },
    ],
  });

  // 9. Épreuves de certification avec jury
  const jury = await semerJury({ sessionOctobreId: sessionT.id, sessionEnCoursId: sessionC.id, formatriceId: formatrice.id, maintenant: new Date() });

  console.info(
    `Démo Qualiopi prête : 3 sessions (dont mars 2025 pour le bilan pédagogique et financier), une formatrice (${EMAIL_FORMATRICE}), ${stagiaires.length} stagiaires fictifs${eleve ? " et l’élève de test" : ""}, 4 questionnaires, 2 réclamations, 3 actions d’amélioration, 4 entrées de veille.`,
  );
  console.info(jury);
}

// Seulement les données du jury, sur une démo déjà semée (base en ligne : rien d'autre n'est effacé). Il faut la
// session d'octobre 2026 de la formation de démonstration ; celle en cours et la formatrice sont facultatives.
async function juryUniquement() {
  const sessions = await prisma.sessionFormation.findMany({
    where: { nom: { in: [SESSION_OCTOBRE, SESSION_EN_COURS] }, formation: { slug: "demonstration" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, nom: true },
  });
  const octobre = sessions.find((s) => s.nom === SESSION_OCTOBRE);
  if (!octobre) throw new Error(`« ${SESSION_OCTOBRE} » introuvable : lancez d’abord le seed complet (sans --jury).`);
  const formatrice = await prisma.user.findUnique({ where: { email: EMAIL_FORMATRICE }, select: { id: true } });
  console.info(
    await semerJury({
      sessionOctobreId: octobre.id,
      sessionEnCoursId: sessions.find((s) => s.nom === SESSION_EN_COURS)?.id ?? null,
      formatriceId: formatrice?.id ?? null,
      maintenant: new Date(),
    }),
  );
}

const JOUR_MS = 86_400_000;
const UA_DEMO = "Mozilla/5.0 (démonstration)";

// Grille d'exemple, juré, épreuve d'octobre (un passage par stagiaire non abandonné, dans tous les états) et épreuve
// à venir (l'élève de test, planifiée demain, pour essayer le côté stagiaire). Remplace d'abord les seules données
// du jury de la démo (identifiants fixes) ; la grille d'exemple est gardée telle quelle si une autre épreuve l'utilise.
async function semerJury(o: { sessionOctobreId: string; sessionEnCoursId: string | null; formatriceId: string | null; maintenant: Date }) {
  const { maintenant } = o;
  // Jour de Paris décalé de n jours, à l'heure dite (heure de Paris)
  const aParis = (n: number, h: string) => dateParis(partiesParis(new Date(maintenant.getTime() + n * JOUR_MS)).jour, h);
  const minutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

  // Ménage ciblé : les deux épreuves de la démo (passages, jurés et notes en cascade), puis la grille d'exemple
  const autres = await prisma.epreuveCertification.count({ where: { grilleId: GRILLE_DEMO, id: { notIn: [EPREUVE_OCTOBRE, EPREUVE_A_VENIR] } } });
  await prisma.epreuveCertification.deleteMany({ where: { id: { in: [EPREUVE_OCTOBRE, EPREUVE_A_VENIR] } } });
  if (!autres) await prisma.grilleEvaluation.deleteMany({ where: { id: GRILLE_DEMO } });
  else console.warn(`Grille d’exemple gardée telle quelle : ${autres} autre(s) épreuve(s) l’utilisent.`);

  const grille =
    (await prisma.grilleEvaluation.findUnique({ where: { id: GRILLE_DEMO }, select: SELECTION_GRILLE_SOURCE })) ??
    (await prisma.grilleEvaluation.create({
      data: {
        id: GRILLE_DEMO,
        titre: "Animer une action de formation",
        description:
          "Le candidat présente une action de formation qu’il a conçue : le besoin de départ, son déroulé, une séquence animée devant le jury et le bilan qu’il en tire.\n\nPrésentation de 10 minutes, puis 10 minutes de questions du jury.",
        certificationType: "RNCP",
        certificationCode: "00000",
        certificationIntitule: "Formateur interne (certification fictive)",
        blocCode: "BC02",
        blocIntitule: "Concevoir, animer et évaluer une action de formation",
        certificateurNom: "Certificateur fictif",
        certificateurSiret: "90000000000060",
        mentionPied:
          "Pièce justificative de l’évaluation du bloc BC02. Certification et certificateur fictifs, créés pour la démonstration : ce document n’a aucune valeur officielle.",
        competences: {
          create: COMPETENCES_DEMO.map((c, i) => ({
            id: `demo-jury-c${i + 1}`,
            position: i,
            code: c.code,
            intitule: c.intitule,
            criteres: { create: c.criteres.map((texte, j) => ({ id: `demo-jury-c${i + 1}-${j + 1}`, position: j, texte })) },
          })),
        },
      },
      select: SELECTION_GRILLE_SOURCE,
    }));

  const jure = await prisma.user.upsert({
    where: { email: JURE.email },
    update: { role: "JURY", name: JURE.nom },
    create: { id: randomUUID(), name: JURE.nom, email: JURE.email, emailVerified: true, role: "JURY" },
    select: { id: true, name: true },
  });
  const formatrice = o.formatriceId ? await prisma.user.findUnique({ where: { id: o.formatriceId }, select: { id: true, name: true } }) : null;
  const jures = [jure, ...(formatrice ? [formatrice] : [])];

  // Copie figée posée à la première écriture de l'épreuve (l'auto-évaluation de Jeanne, 9 jours avant)
  const instantaneLe = aParis(-9, "10:00");
  const instantane = instantaneDepuisGrille(grille, instantaneLe);
  // Identifiants des critères [compétence][critère], sur la grille réellement lue
  const criteres = instantane.competences.map((c) => c.criteres.map((cr) => cr.id));
  const auto = (tableau: ValeurNote[][] | undefined): Record<string, ValeurNote> =>
    Object.fromEntries(criteres.flatMap((ligne, i) => ligne.flatMap((id, j) => (tableau?.[i]?.[j] === undefined ? [] : [[id, tableau[i][j]]]))));

  const epreuveOctobre = await prisma.epreuveCertification.create({
    data: {
      id: EPREUVE_OCTOBRE,
      sessionId: o.sessionOctobreId,
      grilleId: grille.id,
      modalite: "PRESENTIEL",
      lieu: "Salle Atelier, 12 rue de l’Exemple, 75011 Paris",
      dureePresentationMin: 10,
      dureeQuestionsMin: 10,
      dureeCreneauMin: 30,
      transitionMin: 15,
      instantane,
      instantaneLe,
    },
    select: { id: true },
  });
  const inscriptions = await prisma.inscription.findMany({
    where: { sessionId: o.sessionOctobreId, statut: { not: "ABANDON" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, userId: true, user: { select: { name: true } } },
  });

  const bilan: string[] = [];
  for (const [k, inscription] of inscriptions.entries()) {
    const scenario = SCENARIOS[k];
    if (!scenario) break;
    const passageId = randomUUID();
    let debut: Date | null = null;
    let statut: StatutPassage = "PLANIFIE";
    let reporteDepuis: Date | null = null;
    if (scenario === "valide_signe") debut = aParis(-6, "09:00");
    else if (scenario === "non_valide") debut = aParis(-6, "09:45");
    else if (scenario === "absent") debut = aParis(-6, "10:30");
    else if (scenario === "en_cours") debut = minutes(new Date(Math.floor(maintenant.getTime() / 60_000) * 60_000), -10);
    else if (scenario === "planifie") debut = aParis(3, "14:00");
    else if (scenario === "reporte") {
      reporteDepuis = aParis(-6, "11:15");
      debut = aParis(7, "09:00");
      statut = "REPORTE";
    } else statut = "A_PLANIFIER";
    if (scenario === "absent") statut = "ABSENT";

    // Une ligne par critère noté ou commenté
    const tableau = NOTES_DEMO[scenario];
    const observations = OBSERVATIONS_DEMO[scenario] ?? {};
    const lignesNotes = criteres.flatMap((ligne, i) =>
      ligne.flatMap((critereId, j) => {
        const valeur = tableau?.[i]?.[j] ?? null;
        const observation = observations[`${i}-${j}`] ?? null;
        return valeur === null && observation === null ? [] : [{ critereId, valeur, observation }];
      }),
    );
    const notes: Record<string, ValeurNote> = Object.fromEntries(lignesNotes.flatMap((n) => (n.valeur === null ? [] : [[n.critereId, n.valeur]])));
    const synthese = SYNTHESES_DEMO[scenario] ?? null;
    const autoEvaluation = auto(AUTO_EVALUATIONS[scenario]);

    // Gel : le premier juré signe 10 minutes après la fin du passage ; le second 3 minutes après (grille validée)
    const gele = scenario === "valide_signe" || scenario === "non_valide";
    const figeLe = gele && debut ? minutes(debut, 40) : null;
    const calcul = calculerGrille(instantane.competences, notes, baremeInstantane(instantane));
    const resultat =
      gele && calcul.decision
        ? {
            scoreTotal: calcul.scoreTotal,
            scoreMax: calcul.scoreMax,
            competencesValidees: calcul.competencesValidees,
            competencesTotal: calcul.competencesTotal,
            decision: calcul.decision,
          }
        : null;
    const contenuEmpreinte = resultat ? empreinteContenu({ passageId, instantane, notes: lignesNotes, synthese, resultat }) : null;
    const signature = (role: "jure" | "candidat", userId: string, n: number, signeLe: Date) => {
      const t = trace(n);
      const ip = `192.0.2.${100 + n}`;
      return {
        trace: t,
        ip,
        userAgent: UA_DEMO,
        signeLe,
        empreinte: empreinteSignatureJury({ passageId, role, userId, trace: t, signeLe, ip, userAgent: UA_DEMO, contenuEmpreinte: contenuEmpreinte! }),
      };
    };
    // Qui a signé : le juré toujours au gel, la formatrice aussi pour la grille validée
    const signataires = new Set(figeLe ? (scenario === "valide_signe" ? jures.map((j) => j.id) : [jure.id]) : []);
    // Le candidat de la grille validée a signé le lendemain ; celui de la grille non validée pas encore
    const signatureCandidat = scenario === "valide_signe" && figeLe ? signature("candidat", inscription.userId, 0, aParis(-5, "19:12")) : null;

    await prisma.passageEpreuve.create({
      data: {
        id: passageId,
        epreuveId: epreuveOctobre.id,
        inscriptionId: inscription.id,
        debut,
        fin: debut ? minutes(debut, 30) : null,
        statut: figeLe ? "PASSE" : statut,
        reporteDepuis,
        invitationEnvoyeeLe: debut && scenario !== "reporte" ? aParis(-14, "10:00") : null,
        livrableRecuLe:
          scenario === "valide_signe"
            ? aParis(-8, "17:30")
            : scenario === "non_valide"
              ? aParis(-7, "12:00")
              : scenario === "en_cours"
                ? aParis(-1, "09:00")
                : null,
        synthese,
        syntheseVersion: synthese ? 1 : 0,
        autoEvaluation: Object.keys(autoEvaluation).length ? autoEvaluation : undefined,
        autoEvaluationLe: Object.keys(autoEvaluation).length ? (scenario === "valide_signe" ? instantaneLe : aParis(-2, "18:00")) : null,
        figeLe,
        contenuEmpreinte,
        ...(resultat ?? {}),
        ...(signatureCandidat
          ? {
              candidatTrace: signatureCandidat.trace,
              candidatIp: signatureCandidat.ip,
              candidatUserAgent: signatureCandidat.userAgent,
              candidatEmpreinte: signatureCandidat.empreinte,
              candidatSigneLe: signatureCandidat.signeLe,
            }
          : {}),
        jures: {
          create: jures.map((j, n) => {
            const signe = figeLe && signataires.has(j.id) ? signature("jure", j.id, n + 1, minutes(figeLe, n * 3)) : null;
            return {
              userId: j.id,
              createdAt: minutes(aParis(-20, "10:00"), n),
              ...(signe
                ? { nomSigne: j.name, trace: signe.trace, ip: signe.ip, userAgent: signe.userAgent, empreinte: signe.empreinte, signeLe: signe.signeLe }
                : {}),
            };
          }),
        },
        notes: { create: lignesNotes.map((n) => ({ critereId: n.critereId, valeur: n.valeur, observation: n.observation, parId: jure.id })) },
      },
    });
    bilan.push(`${inscription.user.name} : ${scenario}`);
  }

  // Épreuve à venir : l'élève de test (et tout autre inscrit), en visio demain, sans copie figée de la grille
  let aVenir = 0;
  if (o.sessionEnCoursId) {
    await prisma.epreuveCertification.create({
      data: {
        id: EPREUVE_A_VENIR,
        sessionId: o.sessionEnCoursId,
        grilleId: grille.id,
        modalite: "VISIO",
        lienVisio: LIEN_VISIO,
        dureePresentationMin: 10,
        dureeQuestionsMin: 10,
      },
    });
    const inscrits = await prisma.inscription.findMany({
      where: { sessionId: o.sessionEnCoursId, statut: { not: "ABANDON" } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    for (const [k, i] of inscrits.entries()) {
      const debut = aParis(1, `${String(10 + k).padStart(2, "0")}:00`);
      await prisma.passageEpreuve.create({
        data: {
          epreuveId: EPREUVE_A_VENIR,
          inscriptionId: i.id,
          debut,
          fin: minutes(debut, 30),
          statut: "PLANIFIE",
          invitationEnvoyeeLe: minutes(maintenant, -60),
          jures: { create: jures.map((j, n) => ({ userId: j.id, createdAt: minutes(maintenant, n - 120) })) },
        },
      });
      aVenir += 1;
    }
  }

  return `Jury : grille « ${grille.titre} » (${instantane.competences.length} compétences), juré ${JURE.email}, épreuve d’octobre (${bilan.join(", ")})${
    o.sessionEnCoursId ? `, épreuve à venir (${aVenir} passage${aVenir > 1 ? "s" : ""} demain)` : ""
  }.`;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
