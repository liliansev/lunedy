import "server-only";
import { prisma } from "@/lib/db";
import { etatDeveloppementEquipe } from "@/lib/qualiopi/developpement";
import { periodeParDefaut } from "@/lib/qualiopi/indicateurs";
import { etatIntervenants } from "@/lib/qualiopi/intervenants";
import { etatJury } from "@/lib/qualiopi/jury/indicateurs";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { etatVeille } from "@/lib/qualiopi/veille";
import { EMAIL, FINE, guillemets, INSECABLE } from "@/lib/typographie";
import { champsManquantsFiche } from "@/components/admin/qualiopi/fiche/champs";
import { lireFiche } from "@/lib/validations/qualiopi";

// Couverture du Référentiel national qualité par la plateforme, pour le tableau Qualiopi (/admin/qualiopi).
//
// Sources, vérifiées le 2026-11-14 :
// - Décret n° 2026-728 du 1er août 2026 relatif au référentiel national sur la qualité des actions concourant au
//   développement des compétences (JO n° 0180 du 4 août 2026, NOR TRSD2619632D), en vigueur le 1er novembre 2026 ; il
//   remplace le I de l'annexe du chapitre VI du titre Ier du livre III de la sixième partie du code du travail :
//   https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054608509
// - Guide de lecture du référentiel national qualité, V.10 de novembre 2026 (DGEFP, mis en ligne le 30 octobre 2026),
//   pour le champ de chaque indicateur (commun ou spécifique, et à quelles catégories d'actions) et les nouveaux entrants :
//   https://travail-emploi.gouv.fr/referentiel-national-qualite-guide-de-lecture-qualiopi
//   (copie du PDF lue, le site du ministère refusant les accès automatisés :
//   https://certiforma.fr/wp-content/uploads/2026/10/guide-lecture-qualiopi-v10-novembre-2026.pdf)
// - Arrêté du 28 octobre 2026 relatif aux modalités d'audit et d'accréditation (JO n° 0256 du 1er novembre 2026, NOR
//   TRSD2609878A) : 8 intervenants par formation (indicateur 19), 50 % d'heures par des intervenants permanents
//   (indicateur 20), audits possibles sur l'ancien référentiel jusqu'au 31 décembre 2026 :
//   https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055041105
// - Synthèses des changements : https://www.akto.fr/qualiopi-version-actualisee-referentiel-national-qualite/ ,
//   https://formation.lefebvre-dalloz.fr/actualite/le-referentiel-national-qualiopi-est-actualise ,
//   https://www.lexisveille.fr/formation-professionnelle-modifications-du-referentiel-national-qualiopi
//
// 7 critères inchangés, 33 indicateurs (32 jusqu'au 31 octobre 2026, décret n° 2019-565), sans renumérotation ; le 33
// est nouveau (CFA). « texteOfficiel » reprend mot pour mot l'indicateur tel que le guide V.10 cite l'annexe du décret
// (seules les apostrophes et les espaces avant les deux-points sont mises aux règles de la plateforme ; Légifrance
// donne en plus une virgule dans le 3, « poursuites d’études, et les débouchés », et dans le 19, « par formation,
// fixé ») ; « intitule » en est le résumé court montré dans la liste, le texte entier fait foi.
//
// Pour chaque indicateur : ce que la plateforme fournit comme preuve (avec la page), et un état calculé sur la base :
// - « couvert » : la preuve existe dans la plateforme (questionnaire actif et réponses, fiche publique…) ;
// - « a-completer » : la plateforme sait le prouver, il manque une saisie (raisons données) ;
// - « hors-plateforme » : l'organisme le prouve ailleurs (ce qu'il faut préparer est dit) ;
// - « selon-actions » : l'indicateur ne vise que certaines actions (certifiantes, alternance, apprentissage,
//   sous-traitance, formation en situation de travail) ; non applicable sinon, à justifier auprès de l'auditeur.
//   Exception : le 3 (actions certifiantes) est calculé dès qu'une épreuve de certification existe (2026-11-19).

export const REFERENTIEL = {
  nom: "Référentiel national qualité",
  texte: "décret n° 2026-728 du 1er août 2026",
  enVigueurLe: "2026-11-01",
  source: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054608509",
} as const;

// Intitulés officiels des critères (article R. 6316-1 du code du travail, repris par le guide V.10) ; `court` : le nom
// du critère dans les onglets du tableau Qualiopi (2026-12-11), l'intitulé officiel reste en tête de son volet.
export const CRITERES = [
  {
    numero: 1,
    court: "Information du public",
    intitule: "Les conditions d’information du public sur les prestations proposées, les délais pour y accéder et les résultats obtenus",
  },
  {
    numero: 2,
    court: "Objectifs et conception",
    intitule:
      "L’identification précise des objectifs des prestations proposées et l’adaptation de ces prestations aux publics bénéficiaires lors de la conception des prestations",
  },
  {
    numero: 3,
    court: "Accueil et suivi",
    intitule: "L’adaptation aux publics bénéficiaires des prestations et des modalités d’accueil, d’accompagnement, de suivi et d’évaluation mises en œuvre",
  },
  { numero: 4, court: "Moyens pédagogiques", intitule: "L’adéquation des moyens pédagogiques, techniques et d’encadrement aux prestations mises en œuvre" },
  {
    numero: 5,
    court: "Compétences des équipes",
    intitule: "La qualification et le développement des connaissances et compétences des personnels chargés de mettre en œuvre les prestations",
  },
  { numero: 6, court: "Environnement professionnel", intitule: "L’inscription et l’investissement du prestataire dans son environnement professionnel" },
  {
    numero: 7,
    court: "Appréciations et réclamations",
    intitule: "Le recueil et la prise en compte des appréciations et des réclamations formulées par les parties prenantes aux prestations délivrées",
  },
] as const;

export type Portee = "certifiantes" | "alternance" | "apprentissage" | "sous-traitance" | "situation-travail";
export const LIBELLES_PORTEE: Record<Portee, string> = {
  certifiantes: "Actions certifiantes",
  alternance: "Formations en alternance",
  apprentissage: "Apprentissage (CFA)",
  "sous-traitance": "Sous-traitance ou portage salarial",
  "situation-travail": "Formation en situation de travail",
};

// Catégories d'actions de l'article L. 6313-1 telles que le guide V.10 les nomme : OF (actions de formation), CFA
// (apprentissage), VAE, CBC (bilans de compétences)
export type Categorie = "OF" | "CFA" | "VAE" | "CBC";
export const LIBELLES_CATEGORIE: Record<Categorie, string> = {
  OF: "actions de formation",
  CFA: "apprentissage",
  VAE: "VAE",
  CBC: "bilans de compétences",
};

export type EtatCouverture = "couvert" | "a-completer" | "hors-plateforme" | "selon-actions";

type Definition = {
  numero: number;
  critere: number;
  // Résumé court, montré dans la liste
  intitule: string;
  // Texte de l'indicateur, mot pour mot (voir l'en-tête), montré en détail
  texteOfficiel: string;
  // Indicateur spécifique : les seules catégories d'actions visées ; null : indicateur commun (guide V.10)
  specifique: readonly Categorie[] | null;
  // Nouveaux entrants : processus formalisé vérifié à l'audit initial, mise en œuvre à l'audit de surveillance (guide V.10)
  nouveauxEntrants?: true;
  // Ce que la plateforme fournit (vide : rien, l'indicateur se prouve ailleurs)
  preuve: string | null;
  lien: { href: string; libelle: string } | null;
  // Ce que l'organisme prépare hors de la plateforme
  aPreparer: string | null;
  portee?: Portee;
};

export const INDICATEURS_RNQ: readonly Definition[] = [
  {
    numero: 1,
    critere: 1,
    intitule: "Information accessible, détaillée et vérifiable sur les prestations, sans mention trompeuse",
    texteOfficiel:
      "Le prestataire diffuse une information accessible au public, détaillée et vérifiable sur les prestations proposées : prérequis, objectifs, type de reconnaissance de la formation délivrée, durée, modalités pédagogiques et de financements, délais d’accès, tarifs, contacts, méthodes mobilisées et modalités d’évaluation, accessibilité aux personnes en situation de handicap. Sa communication ne comporte aucune mention de nature à induire le public en erreur, notamment sur les conditions d’accès, le contenu, les modalités pédagogiques, le financement des formations, les droits ou l’absence de droits de poursuite d’études conférés par la formation préparée.",
    specifique: null,
    preuve: "Fiche de chaque formation et sa page de programme publique (objectifs, prérequis, durée, modalités, délais, tarif, accessibilité, contacts).",
    lien: { href: "/admin/formations", libelle: "Formations" },
    aPreparer: null,
  },
  {
    numero: 2,
    critere: 1,
    intitule: "Indicateurs de résultats adaptés, aux modalités de calcul transparentes",
    texteOfficiel:
      "Le prestataire diffuse des indicateurs de résultats adaptés à la nature des prestations mises en œuvre et des publics accueillis en précisant de manière transparente leurs modalités de calcul ou en s’appuyant sur des dispositifs existants.",
    specifique: null,
    nouveauxEntrants: true,
    preuve: "Satisfaction, complétion, abandon, réalisation et acquis calculés sur les sessions, publiés sur la page des indicateurs.",
    lien: { href: "/admin/reglages/organisme#reglages-qualiopi-indicateurs", libelle: "Publication des indicateurs" },
    aPreparer: null,
  },
  {
    numero: 3,
    critere: 1,
    intitule: "Taux d’obtention des certifications, blocs, passerelles, poursuites d’études et débouchés",
    texteOfficiel:
      "Lorsque le prestataire met en œuvre des prestations conduisant à une certification professionnelle, il informe sur les taux d’obtention des certifications préparées, les possibilités de valider un/ou des blocs de compétences, ainsi que sur les équivalences, passerelles, suites de parcours, en particulier les poursuites d’études et les débouchés.",
    specifique: ["OF", "CFA", "VAE"],
    nouveauxEntrants: true,
    preuve:
      "Taux de blocs validés au jury des épreuves de certification, publié avec les indicateurs de résultats ; champs « Certification » et « Débouchés » de la fiche, montrés sur la page de programme.",
    lien: { href: "/admin/formations", libelle: "Formations" },
    aPreparer:
      "Taux d’obtention de la certification entière auprès du certificateur (résultats officiels ou déclaratifs, en le disant), équivalences, passerelles et poursuites d’études possibles.",
    portee: "certifiantes",
  },
  {
    numero: 4,
    critere: 2,
    intitule: "Analyse du besoin du bénéficiaire, avec l’entreprise ou le financeur",
    texteOfficiel: "Le prestataire analyse le besoin du bénéficiaire en lien avec l’entreprise et/ou le financeur concerné(s).",
    specifique: null,
    preuve: "Questionnaire de recueil des besoins rempli par chaque stagiaire avant l’entrée.",
    lien: { href: "/admin/questionnaires", libelle: "Questionnaires" },
    aPreparer: "Échanges avec l’entreprise ou le financeur (devis, convention, comptes rendus).",
  },
  {
    numero: 5,
    critere: 2,
    intitule: "Objectifs opérationnels et évaluables de la prestation",
    texteOfficiel: "Le prestataire définit les objectifs opérationnels et évaluables de la prestation.",
    specifique: null,
    preuve: "Objectifs de la fiche de chaque formation.",
    lien: { href: "/admin/formations", libelle: "Formations" },
    aPreparer: null,
  },
  {
    numero: 6,
    critere: 2,
    intitule: "Contenus et modalités de mise en œuvre adaptés aux objectifs et aux publics",
    texteOfficiel:
      "Le prestataire établit les contenus et les modalités de mise en œuvre de la prestation, adaptés aux objectifs définis et aux publics bénéficiaires.",
    specifique: null,
    preuve: "Programme publié (modules et leçons), méthodes et modalité de la fiche.",
    lien: { href: "/admin/formations", libelle: "Formations" },
    aPreparer: null,
  },
  {
    numero: 7,
    critere: 2,
    intitule: "Adéquation du contenu à la certification visée et capacité à l’assurer",
    texteOfficiel:
      "Lorsque le prestataire met en œuvre des prestations conduisant à une certification professionnelle, il s’assure de l’adéquation du ou des contenus de la prestation aux exigences de la certification visée et peut prouver sa capacité à assurer cette certification, y compris en qualité d’organisme habilité.",
    specifique: ["OF", "CFA"],
    preuve: null,
    lien: null,
    aPreparer: "Tableau de correspondance entre le programme et le référentiel de la certification, habilitation ou convention avec le certificateur.",
    portee: "certifiantes",
  },
  {
    numero: 8,
    critere: 2,
    intitule: "Positionnement et évaluation des acquis à l’entrée",
    texteOfficiel: "Le prestataire détermine les procédures de positionnement et d’évaluation des acquis à l’entrée de la prestation.",
    specifique: ["OF", "CFA"],
    preuve: "Évaluation des acquis passée à l’entrée de la session (mêmes questions qu’à la sortie).",
    lien: { href: "/admin/questionnaires", libelle: "Questionnaires" },
    aPreparer: null,
  },
  {
    numero: 9,
    critere: 3,
    intitule: "Information des bénéficiaires sur le déroulement de la prestation",
    texteOfficiel: "Le prestataire informe les publics bénéficiaires des conditions de déroulement de la prestation.",
    specifique: null,
    preuve: "Livret d’accueil et règlement intérieur remis dans l’espace du stagiaire, acceptation datée.",
    lien: { href: "/admin/reglages/organisme#reglages-qualiopi-textes", libelle: "Livret et règlement" },
    aPreparer: null,
  },
  {
    numero: 10,
    critere: 3,
    intitule: "Adaptation de la prestation, de l’accompagnement et du suivi",
    texteOfficiel: "Le prestataire met en œuvre et adapte la prestation, l’accompagnement et le suivi aux publics bénéficiaires.",
    specifique: null,
    preuve: "Sessions, besoins d’adaptation notés par stagiaire, temps passé sur les leçons et émargement.",
    lien: { href: "/admin/sessions", libelle: "Sessions" },
    aPreparer: null,
  },
  {
    numero: 11,
    critere: 3,
    intitule: "Évaluation de l’atteinte des objectifs par les bénéficiaires",
    texteOfficiel: "Le prestataire évalue l’atteinte par les publics bénéficiaires des objectifs de la prestation.",
    specifique: null,
    nouveauxEntrants: true,
    preuve:
      "Évaluation des acquis à la sortie, comparée à l’entrée ; quiz et livrables corrigés. Formations certifiantes : grilles d’évaluation du jury signées.",
    lien: { href: "/admin/questionnaires", libelle: "Questionnaires" },
    aPreparer: null,
  },
  {
    numero: 12,
    critere: 3,
    intitule: "Engagement des bénéficiaires, prévention des ruptures, des violences et des discriminations",
    texteOfficiel:
      "Le prestataire décrit et met en œuvre les mesures pour favoriser l’engagement des bénéficiaires et prévenir les ruptures de parcours. Il s’assure de la prévention et du traitement de toute situation de violence, dont les violences sexistes et sexuelles, de harcèlement ou de discrimination dans le cadre de leur formation.",
    specifique: null,
    preuve: "Suivi de la progression et du temps passé, relances et automatisations, statut d’abandon tracé.",
    lien: { href: "/admin/sessions", libelle: "Sessions" },
    aPreparer: "Procédure de prévention et de traitement des violences, dont sexistes et sexuelles, du harcèlement et des discriminations, et son référent.",
  },
  {
    numero: 13,
    critere: 3,
    intitule: "Missions anticipées et coordination des apprentissages en centre et en entreprise",
    texteOfficiel:
      "Pour les formations en alternance, le prestataire, en lien avec l’entreprise, anticipe avec l’apprenant les missions confiées, à court, moyen et long terme, et assure la coordination et la progressivité des apprentissages réalisés en centre de formation et en entreprise.",
    specifique: ["OF", "CFA"],
    nouveauxEntrants: true,
    preuve: null,
    lien: null,
    aPreparer: "Échanges avec l’entreprise sur les missions confiées à l’alternant.",
    portee: "alternance",
  },
  {
    numero: 14,
    critere: 3,
    intitule: "Accompagnement socio-professionnel, éducatif et à la citoyenneté, traitement sans délai des ruptures",
    texteOfficiel:
      "Le prestataire met en œuvre un accompagnement socio-professionnel, éducatif et relatif à l’exercice de la citoyenneté. Il dispose d’une procédure de traitement sans délai des situations de rupture liées à des difficultés, violences ou discriminations subies par l’apprenant en formation ou dans l’entreprise d’accueil.",
    specifique: ["CFA"],
    nouveauxEntrants: true,
    preuve: null,
    lien: null,
    aPreparer: "Actions d’accompagnement des apprentis et procédure de traitement sans délai des ruptures.",
    portee: "apprentissage",
  },
  {
    numero: 15,
    critere: 3,
    intitule: "Information des apprentis sur leurs droits, devoirs, santé, sécurité et dispositifs de signalement",
    texteOfficiel:
      "Le prestataire informe les apprentis de leurs droits et devoirs en tant qu’apprentis et salariés ainsi que des règles applicables en matière de santé et de sécurité en milieu professionnel, de manière renforcée lorsqu’ils sont mineurs. Il les informe des dispositifs d’accompagnement, de prévention et de signalement des situations de violences, de harcèlement moral ou sexuel, d’agissements sexistes et de discriminations, ainsi que des interlocuteurs susceptibles de les accompagner. Il communique les coordonnées du médiateur de l’apprentissage et veille à signaler les dysfonctionnements à l’inspection du travail.",
    specifique: ["CFA"],
    preuve: null,
    lien: null,
    aPreparer: "Livret de l’apprenti, dispositifs de signalement, coordonnées du médiateur de l’apprentissage.",
    portee: "apprentissage",
  },
  {
    numero: 16,
    critere: 3,
    intitule: "Présentation à la certification selon les exigences du certificateur",
    texteOfficiel:
      "Lorsque le prestataire met en œuvre des formations conduisant à une certification professionnelle, il s’assure que les conditions de présentation des bénéficiaires à la certification respectent les exigences formelles de l’autorité de certification.",
    specifique: ["OF", "CFA", "VAE"],
    preuve: null,
    lien: null,
    aPreparer: "Inscriptions aux épreuves et règles du certificateur.",
    portee: "certifiantes",
  },
  {
    numero: 17,
    critere: 4,
    intitule: "Moyens humains et techniques adaptés, environnement approprié",
    texteOfficiel:
      "Le prestataire met à disposition ou s’assure de la mise à disposition des moyens humains et techniques adaptés et d’un environnement approprié (conditions, locaux, équipements, plateaux techniques…).",
    specifique: null,
    preuve: "La plateforme elle-même : leçons, vidéos, lives, compte observateur possible pour l’auditeur.",
    lien: { href: "/admin/formations", libelle: "Formations" },
    aPreparer: "Liste des moyens humains et techniques mobilisés par formation.",
  },
  {
    numero: 18,
    critere: 4,
    intitule: "Mobilisation et coordination des intervenants",
    texteOfficiel:
      "Le prestataire mobilise et coordonne les différents intervenants internes et/ou externes (pédagogiques, administratifs, logistiques, commerciaux…).",
    specifique: null,
    preuve: "Référents pédagogique et administratif nommés dans les réglages.",
    lien: { href: "/admin/reglages/organisme", libelle: "Organisme" },
    aPreparer: "Organigramme et rôle de chaque intervenant.",
  },
  {
    numero: 19,
    critere: 4,
    intitule: "Ressources pédagogiques, suivi effectif à distance, référent pédagogique par formation",
    texteOfficiel:
      "Le prestataire met à disposition du bénéficiaire des ressources pédagogiques et permet à celui-ci de se les approprier. Lorsque des modules pédagogiques sont réalisés à distance, le prestataire vérifie l’effectivité de leur suivi par les apprenants. Au-delà d’un nombre d’intervenants par formation fixé par arrêté du ministre chargé de la formation professionnelle, le prestataire dispose d’un référent pédagogique par formation chargé d’assurer la coordination pédagogique entre les intervenants.",
    specifique: null,
    nouveauxEntrants: true,
    preuve: "Leçons publiées, fichiers joints, temps passé par leçon (effectivité du suivi à distance).",
    lien: { href: "/admin/statistiques", libelle: "Statistiques" },
    aPreparer: "Au-delà de 8 intervenants sur une formation (arrêté du 28 octobre 2026), un référent pédagogique pour cette formation.",
  },
  {
    numero: 20,
    critere: 4,
    intitule: "Mobilité, référent handicap, conseil de perfectionnement, gouvernance et supervision",
    texteOfficiel:
      "Le prestataire dispose d’un personnel dédié à l’appui à la mobilité nationale et internationale, d’un référent handicap et d’un conseil de perfectionnement. Il s’assure de la qualité du pilotage de la formation, de la participation des apprentis, formateurs et entreprises à sa gouvernance. Lorsque la proportion d’heures d’enseignement réalisées par des intervenants permanents est inférieure à un seuil fixé par arrêté du ministre chargé de la formation professionnelle, le prestataire s’assure des modalités renforcées de supervision pédagogique et de contrôle de la qualité des interventions.",
    specifique: ["CFA"],
    preuve: null,
    lien: null,
    aPreparer:
      "Personnel dédié à la mobilité, conseil de perfectionnement et ses comptes rendus, participation des apprentis, formateurs et entreprises ; supervision renforcée sous 50 % d’heures par des permanents (arrêté du 28 octobre 2026).",
    portee: "apprentissage",
  },
  {
    numero: 21,
    critere: 5,
    intitule: "Compétences des intervenants déterminées, mobilisées et évaluées",
    texteOfficiel:
      "Le prestataire détermine, mobilise et évalue les compétences des différents intervenants internes et/ou externes, adaptées aux prestations.",
    specifique: null,
    preuve:
      "Fiche de chaque intervenant : domaines, diplômes, expérience, formations suivies, sessions confiées, satisfaction de ses stagiaires et points d’évaluation.",
    lien: { href: "/admin/equipe", libelle: "Équipe" },
    aPreparer: "Les CV et diplômes eux-mêmes, si l’auditeur veut les voir ; les intervenants extérieurs sans compte.",
  },
  {
    numero: 22,
    critere: 5,
    intitule: "Entretien et développement des compétences des salariés",
    texteOfficiel: "Le prestataire entretient et développe les compétences de ses salariés, adaptées aux prestations qu’il délivre.",
    specifique: null,
    nouveauxEntrants: true,
    preuve:
      "Registre de chaque membre de l’équipe : statut, entretiens de parcours professionnel et leurs échéances (dans l’année qui suit l’embauche, puis tous les 4 ans, état des lieux à 8 ans), formations suivies et échanges de pratiques.",
    lien: { href: "/admin/equipe", libelle: "Équipe" },
    aPreparer:
      "Le plan de développement des compétences et les comptes rendus signés, si l’auditeur veut les voir ; les salariés sans compte sur la plateforme ; les formations à la pédagogie et aux violences sexistes et sexuelles, que le guide cite.",
  },
  {
    numero: 23,
    critere: 6,
    intitule: "Veille légale et réglementaire sur la formation professionnelle",
    texteOfficiel: "Le prestataire réalise une veille légale et réglementaire sur le champ de la formation professionnelle et en exploite les enseignements.",
    specifique: null,
    preuve: "Journal de veille réglementaire : sources, ce que vous en retenez, ce que ça change et les actions d’amélioration qui en sont nées.",
    lien: { href: "/admin/veille?type=reglementaire", libelle: "Veille" },
    aPreparer: "Vos abonnements (Centre Inffo, DREETS, OPCO), si l’auditeur veut les voir.",
  },
  {
    numero: 24,
    critere: 6,
    intitule: "Veille sur les compétences, les métiers et les emplois",
    texteOfficiel:
      "Le prestataire réalise une veille sur les évolutions des compétences, des métiers et des emplois dans ses secteurs d’intervention et en exploite les enseignements.",
    specifique: null,
    nouveauxEntrants: true,
    preuve: "Journal de veille sur les métiers et les compétences : sources, ce que vous en retenez et ce que ça change pour vos formations.",
    lien: { href: "/admin/veille?type=metiers", libelle: "Veille" },
    aPreparer: "Vos sources sur les métiers visés (France Travail, observatoires de branche, RNCP), si l’auditeur veut les voir.",
  },
  {
    numero: 25,
    critere: 6,
    intitule: "Veille sur les innovations pédagogiques et technologiques",
    texteOfficiel:
      "Le prestataire réalise une veille sur les innovations pédagogiques et technologiques permettant une évolution de ses prestations et en exploite les enseignements.",
    specifique: null,
    nouveauxEntrants: true,
    preuve: "Journal de veille pédagogique et technologique : sources, ce que vous en retenez et les évolutions de vos formations.",
    lien: { href: "/admin/veille?type=pedagogique", libelle: "Veille" },
    aPreparer: "Vos sources sur les outils et méthodes pédagogiques, si l’auditeur veut les voir.",
  },
  {
    numero: 26,
    critere: 6,
    intitule: "Expertise, outils et réseaux pour les publics en situation de handicap",
    texteOfficiel:
      "Le prestataire mobilise les expertises, outils et réseaux nécessaires pour accueillir, accompagner/former ou orienter les publics en situation de handicap.",
    specifique: null,
    nouveauxEntrants: true,
    preuve: "Référent handicap, accessibilité de chaque fiche, besoins d’adaptation notés par stagiaire.",
    lien: { href: "/admin/reglages/organisme", libelle: "Organisme" },
    aPreparer: "Liste des partenaires (Agefiph, Cap emploi, MDPH, Ressource Handicap Formation).",
  },
  {
    numero: 27,
    critere: 6,
    intitule: "Conformité au référentiel des sous-traitants ou du portage salarial",
    texteOfficiel:
      "Lorsque le prestataire fait appel à la sous-traitance ou au portage salarial, il s’assure du respect de la conformité au présent référentiel et en assure la traçabilité dans les contrats de sous-traitance.",
    specifique: null,
    preuve: null,
    lien: null,
    aPreparer: "Contrats de sous-traitance et contrôle de leur conformité.",
    portee: "sous-traitance",
  },
  {
    numero: 28,
    critere: 6,
    intitule: "Partenaires socio-économiques pour les périodes en situation de travail",
    texteOfficiel:
      "Lorsque les prestations dispensées au bénéficiaire comprennent des périodes de formation en situation de travail, le prestataire mobilise son réseau de partenaires socio-économiques pour coconstruire l’ingénierie de formation et favoriser l’accueil en entreprise.",
    specifique: ["OF", "CFA"],
    preuve: null,
    lien: null,
    aPreparer: "Conventions et échanges avec les entreprises d’accueil.",
    portee: "situation-travail",
  },
  {
    numero: 29,
    critere: 6,
    intitule: "Actions pour l’insertion professionnelle ou la poursuite d’études",
    texteOfficiel:
      "Le prestataire développe des actions qui concourent à l’insertion professionnelle ou la poursuite d’étude par la voie de l’apprentissage ou par toute autre voie permettant de développer leurs connaissances et leurs compétences.",
    specifique: ["CFA"],
    preuve: null,
    lien: null,
    aPreparer: "Actions menées pour l’insertion des apprentis.",
    portee: "apprentissage",
  },
  {
    numero: 30,
    critere: 7,
    intitule: "Recueil des appréciations des parties prenantes",
    texteOfficiel:
      "Le prestataire recueille les appréciations des parties prenantes : bénéficiaires, financeurs (le cas échéant), équipes pédagogiques et entreprise concernées.",
    specifique: null,
    preuve: "Satisfaction à chaud et à froid des stagiaires.",
    lien: { href: "/admin/questionnaires", libelle: "Questionnaires" },
    aPreparer: "Appréciations des financeurs, des entreprises et des formateurs.",
  },
  {
    numero: 31,
    critere: 7,
    intitule: "Traitement des difficultés, des réclamations et des aléas",
    texteOfficiel:
      "Le prestataire met en œuvre des modalités de traitement des difficultés rencontrées par les parties prenantes, des réclamations exprimées par ces dernières, des aléas survenus en cours de prestation.",
    specifique: null,
    preuve: "Formulaire de réclamation du stagiaire, registre, réponse et date de traitement.",
    lien: { href: "/admin/reclamations", libelle: "Réclamations" },
    aPreparer: null,
  },
  {
    numero: 32,
    critere: 7,
    intitule: "Amélioration continue et analyse des risques sur la qualité des formations",
    texteOfficiel:
      "Le prestataire met en œuvre des mesures d’amélioration continue à partir de l’analyse des appréciations et des réclamations, ainsi qu’une analyse des risques sur la qualité des formations délivrées.",
    specifique: null,
    // La page de l'indicateur dans le guide V.10 le reporte à l'audit de surveillance pour les nouveaux entrants, sans
    // qu'il figure dans la liste du préambule
    nouveauxEntrants: true,
    preuve: "Registre des actions d’amélioration, reliées aux réclamations et aux questionnaires.",
    lien: { href: "/admin/amelioration", libelle: "Amélioration continue" },
    aPreparer: "Analyse des risques sur la qualité des formations (absences, compétences, partenariats, modèle économique).",
  },
  {
    numero: 33,
    critere: 7,
    intitule: "Évaluation des contenus et des enseignements par les apprenants",
    texteOfficiel:
      "Le prestataire met en place un dispositif d’évaluation des contenus et des enseignements par les apprenants, distinct du recueil général de satisfaction, dont les résultats sont partagés avec les équipes pédagogiques et donnent lieu à la formalisation d’une démarche d’amélioration continue, dont il mesure périodiquement l’efficacité.",
    specifique: ["CFA"],
    preuve: "Un questionnaire dédié aux contenus, distinct de la satisfaction, peut s’y prêter.",
    lien: { href: "/admin/questionnaires", libelle: "Questionnaires" },
    aPreparer: "Dispositif d’évaluation des enseignements, partage des résultats avec l’équipe pédagogique et mesure périodique de son efficacité.",
    portee: "apprentissage",
  },
];

export type IndicateurCouverture = Definition & { etat: EtatCouverture; raisons: string[] };

const TRENTE_JOURS = 30 * 86_400_000;

// Ce que la base sait, lu en une fois
async function faits() {
  const ilYa30Jours = new Date(Date.now() - TRENTE_JOURS);
  const [
    reglages,
    formations,
    questionnaires,
    reponses,
    sessions,
    inscriptions,
    acceptations,
    adaptations,
    temps,
    signatures,
    reclamationsVieilles,
    ameliorations,
    leconsPubliees,
    intervenants,
    veille,
    sessionsSansIntervenant,
    developpement,
    jury,
  ] = await Promise.all([
    lireReglagesQualiopi(),
    prisma.formation.findMany({ where: { statut: "PUBLIEE" }, select: { titre: true, fiche: true } }),
    prisma.questionnaire.groupBy({ by: ["type"], where: { actif: true }, _count: true }),
    prisma.reponseQuestionnaire.groupBy({ by: ["moment"], where: { questionnaire: { type: "EVALUATION" } }, _count: true }),
    prisma.sessionFormation.count(),
    prisma.inscription.count(),
    prisma.inscription.count({ where: { reglementAccepteLe: { not: null } } }),
    prisma.inscription.count({ where: { besoinsAdaptation: { not: null } } }),
    prisma.tempsLecon.count(),
    prisma.signatureEmargement.count(),
    prisma.reclamation.count({ where: { statut: { not: "TRAITEE" }, createdAt: { lt: ilYa30Jours } } }),
    prisma.actionAmelioration.count(),
    prisma.lecon.count({ where: { statut: "PUBLIEE", module: { formation: { statut: "PUBLIEE" } } } }),
    etatIntervenants(),
    etatVeille(),
    // Sessions qu'aucun compte de l'équipe n'anime (intervenant extérieur, nommé seulement) : sans fiche d'intervenant
    prisma.sessionFormation.count({ where: { formateurs: { none: {} } } }),
    etatDeveloppementEquipe(),
    // Épreuves de certification (indicateur 3), sur la période des indicateurs publiés
    etatJury(periodeParDefaut()),
  ]);
  const reponsesParType = await prisma.reponseQuestionnaire.groupBy({ by: ["questionnaireId"], _count: true });
  const typesDesQuestionnaires = reponsesParType.length
    ? await prisma.questionnaire.findMany({ where: { id: { in: reponsesParType.map((r) => r.questionnaireId) } }, select: { id: true, type: true } })
    : [];
  const typeDe = new Map(typesDesQuestionnaires.map((q) => [q.id, q.type]));
  const repondus = new Map<string, number>();
  for (const r of reponsesParType) {
    const type = typeDe.get(r.questionnaireId);
    if (type) repondus.set(type, (repondus.get(type) ?? 0) + r._count);
  }
  const actifs = new Map(questionnaires.map((q) => [q.type as string, q._count]));
  const fiches = formations.map((f) => ({ titre: f.titre, fiche: lireFiche(f.fiche) }));
  return {
    organisme: reglages.organisme,
    livret: Boolean(reglages.livretMd?.trim()),
    reglement: Boolean(reglages.reglementMd?.trim()),
    indicateursPublics: reglages.indicateursPublics,
    fiches,
    actif: (type: string) => (actifs.get(type) ?? 0) > 0,
    reponses: (type: string) => repondus.get(type) ?? 0,
    evaluationEntree: reponses.find((r) => r.moment === "ENTREE")?._count ?? 0,
    evaluationSortie: reponses.find((r) => r.moment === "SORTIE")?._count ?? 0,
    sessions,
    inscriptions,
    acceptations,
    adaptations,
    temps,
    signatures,
    reclamationsVieilles,
    ameliorations,
    leconsPubliees,
    intervenants,
    veille,
    sessionsSansIntervenant,
    developpement,
    jury,
  };
}

type Faits = Awaited<ReturnType<typeof faits>>;

const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? plusieurs : un);

// Raisons qui empêchent de dire l'indicateur couvert ; vide : couvert
function raisonsDe(numero: number, f: Faits): string[] {
  const r: string[] = [];
  const publiques = f.fiches.filter((x) => x.fiche.publique);
  const questionnaire = (type: string, libelle: string, moment?: { reponses: number; libelle: string }) => {
    if (!f.actif(type)) r.push(`Aucun questionnaire ${libelle} actif`);
    else if ((moment ? moment.reponses : f.reponses(type)) === 0) r.push(`Aucune réponse ${moment ? moment.libelle : "reçue"} pour l’instant`);
  };
  switch (numero) {
    case 1: {
      if (!f.fiches.length) r.push("Aucune formation publiée");
      else if (!publiques.length) r.push("Aucune fiche publique");
      for (const x of publiques) {
        const manques = champsManquantsFiche(x.fiche);
        if (manques.length) r.push(`${guillemets(x.titre)}${FINE}: ${manques.join(", ")} à remplir`);
      }
      if (!f.organisme.referentPedagogique?.email && !f.organisme.referentAdministratif?.email) r.push("Aucun contact de référent pour la page publique");
      break;
    }
    case 2:
      if (!f.indicateursPublics) r.push("Indicateurs de résultats non publiés");
      if (!publiques.length) r.push("Aucune fiche publique où les afficher");
      break;
    case 3: {
      // Calculé seulement quand une épreuve existe (couverture()) : taux publié avec les indicateurs de résultats, à
      // partir de 3 passages jugés sur la période, et fiche des formations certifiantes renseignée
      if (!f.indicateursPublics) r.push("Indicateurs de résultats non publiés");
      if (!f.jury.figes) r.push(`Aucun résultat de jury sur les 12${INSECABLE}derniers mois`);
      else if (f.jury.figes < 3) r.push(`Taux publié à partir de 3${INSECABLE}résultats, ${f.jury.figes} pour l’instant`);
      const titres = (liste: string[]) => liste.map(guillemets).join(", ");
      if (f.jury.formationsSansCertification.length) r.push(`Certification à renseigner sur la fiche${FINE}: ${titres(f.jury.formationsSansCertification)}`);
      if (f.jury.formationsSansDebouches.length) r.push(`Débouchés à renseigner sur la fiche${FINE}: ${titres(f.jury.formationsSansDebouches)}`);
      break;
    }
    case 4:
      questionnaire("BESOINS", "de recueil des besoins");
      break;
    case 5:
      if (!f.fiches.some((x) => x.fiche.objectifs)) r.push("Aucune fiche avec ses objectifs");
      break;
    case 6:
      if (!f.leconsPubliees) r.push("Aucune leçon publiée");
      if (!f.fiches.some((x) => x.fiche.methodes && x.fiche.modalite)) r.push("Méthodes et modalité à renseigner sur une fiche au moins");
      break;
    case 8:
      questionnaire("EVALUATION", "d’évaluation des acquis", { reponses: f.evaluationEntree, libelle: "à l’entrée" });
      break;
    case 9:
      if (!f.livret) r.push("Livret d’accueil vide");
      if (!f.reglement) r.push("Règlement intérieur vide");
      if (f.livret && f.reglement && f.inscriptions && !f.acceptations) r.push("Aucun stagiaire ne les a encore acceptés");
      break;
    case 10:
      if (!f.sessions) r.push("Aucune session créée");
      else if (!f.temps && !f.signatures) r.push("Ni temps passé ni émargement enregistré");
      break;
    case 11:
      questionnaire("EVALUATION", "d’évaluation des acquis", { reponses: f.evaluationSortie, libelle: "à la sortie" });
      break;
    case 12:
      if (!f.inscriptions) r.push("Aucun stagiaire inscrit à une session");
      break;
    case 17:
      if (!f.fiches.length) r.push("Aucune formation publiée");
      break;
    case 18:
      if (!f.organisme.referentPedagogique?.nom) r.push("Aucun référent pédagogique");
      if (!f.organisme.referentAdministratif?.nom) r.push("Aucun référent administratif");
      break;
    case 19:
      if (!f.leconsPubliees) r.push("Aucune leçon publiée");
      // Depuis le 1er novembre 2026, l'indicateur exige de vérifier l'effectivité du suivi à distance : le temps passé
      // sur les leçons en est la trace dans la plateforme
      else if (f.inscriptions && !f.temps) r.push("Aucun temps passé enregistré sur les leçons : le suivi à distance n’est pas encore prouvé");
      break;
    case 21: {
      const mobilises = f.intervenants.filter((i) => i.sessions > 0);
      if (!mobilises.length) {
        r.push(f.sessions ? "Aucune session confiée à un intervenant de l’équipe" : "Aucune session créée");
        break;
      }
      const noms = (liste: typeof mobilises) => liste.map((i) => i.nom).join(", ");
      const sansProfil = mobilises.filter((i) => !i.profilComplet);
      if (sansProfil.length) r.push(`Profil de compétences à compléter${FINE}: ${noms(sansProfil)}`);
      const nonEvalues = mobilises.filter((i) => !i.evalue);
      if (nonEvalues.length) r.push(`Aucune évaluation depuis 12${INSECABLE}mois${FINE}: ${noms(nonEvalues)}`);
      if (f.sessionsSansIntervenant)
        r.push(
          `${f.sessionsSansIntervenant} ${pluriel(f.sessionsSansIntervenant, "session sans intervenant rattaché", "sessions sans intervenant rattaché")} à un compte de l’équipe`,
        );
      break;
    }
    case 22: {
      // Le guide V.10 vise l'ensemble du personnel : salariés (entretiens de parcours et leviers de formation) et
      // dirigeant (sa formation continue, comme tout prestataire indépendant) ; un intervenant extérieur relève du 21
      const noms = (liste: typeof f.developpement) => liste.map((d) => d.nom).join(", ");
      const sansStatut = f.developpement.filter((d) => d.manque === "statut");
      const concernes = f.developpement.filter((d) => d.concerne);
      if (sansStatut.length) r.push(`Statut à préciser (salarié, dirigeant ou extérieur)${FINE}: ${noms(sansStatut)}`);
      if (!concernes.length) {
        if (!sansStatut.length) r.push("Aucun salarié ni dirigeant dans l’équipe");
        break;
      }
      const sansEmbauche = concernes.filter((d) => d.manque === "embauche");
      if (sansEmbauche.length) r.push(`Date d’embauche à renseigner${FINE}: ${noms(sansEmbauche)}`);
      const enRetard = concernes.filter((d) => d.entretien?.etat === "en-retard");
      if (enRetard.length) r.push(`Entretien de parcours en retard${FINE}: ${noms(enRetard)}`);
      const etatEnRetard = concernes.filter((d) => d.etatDesLieux?.etat === "en-retard");
      if (etatEnRetard.length) r.push(`État des lieux à 8${INSECABLE}ans en retard${FINE}: ${noms(etatEnRetard)}`);
      const sansAction = concernes.filter((d) => !d.actionRecente);
      if (sansAction.length) r.push(`Aucune action de développement depuis 12${INSECABLE}mois${FINE}: ${noms(sansAction)}`);
      break;
    }
    case 23:
    case 24:
    case 25: {
      const type = numero === 23 ? "REGLEMENTAIRE" : numero === 24 ? "METIERS" : "PEDAGOGIQUE";
      const e = f.veille[type];
      if (!e.recentes) r.push(`Aucune entrée de veille ${LIBELLE_VEILLE[type]} depuis 12${INSECABLE}mois`);
      else if (!e.exploitees) r.push("Aucune entrée ne dit encore ce que la veille change pour vos formations");
      break;
    }
    case 26:
      if (!f.organisme.referentHandicap?.nom || !f.organisme.referentHandicap?.email) r.push(`Aucun référent handicap (nom et ${EMAIL})`);
      if (publiques.length && publiques.some((x) => !x.fiche.accessibilite)) r.push("Accessibilité à renseigner sur chaque fiche publique");
      if (!publiques.length) r.push("Aucune fiche publique qui dise l’accessibilité");
      break;
    case 30:
      questionnaire("SATISFACTION_CHAUD", "de satisfaction à chaud");
      if (f.actif("SATISFACTION_CHAUD") && !f.actif("SATISFACTION_FROID")) r.push("Aucun questionnaire de satisfaction à froid actif");
      break;
    case 31:
      if (f.reclamationsVieilles)
        r.push(
          `${f.reclamationsVieilles} ${pluriel(f.reclamationsVieilles, "réclamation ouverte", "réclamations ouvertes")} depuis plus de 30${INSECABLE}jours`,
        );
      break;
    case 32:
      if (!f.ameliorations) r.push("Aucune action d’amélioration enregistrée");
      break;
  }
  return r;
}

// Indicateurs que l'organisme prouve d'abord ailleurs : « hors plateforme ». Aucun depuis le 2026-11-15 : la veille (23 à
// 25) a son journal, les intervenants (21) leur fiche, le développement des compétences (22) son registre.
const HORS_PLATEFORME = new Set<number>();

const LIBELLE_VEILLE = { REGLEMENTAIRE: "réglementaire", METIERS: "sur les métiers", PEDAGOGIQUE: "pédagogique" } as const;

export async function couverture() {
  const f = await faits();
  const indicateurs: IndicateurCouverture[] = INDICATEURS_RNQ.map((d) => {
    // Une épreuve de certification créée : l'indicateur 3 vise l'organisme, il se calcule
    if (d.portee && !(d.numero === 3 && f.jury.epreuves > 0)) return { ...d, etat: "selon-actions", raisons: [] };
    if (HORS_PLATEFORME.has(d.numero)) return { ...d, etat: "hors-plateforme", raisons: [] };
    const raisons = raisonsDe(d.numero, f);
    return { ...d, etat: raisons.length ? "a-completer" : "couvert", raisons };
  });
  const compte = (etat: EtatCouverture) => indicateurs.filter((i) => i.etat === etat).length;
  return {
    calculeLe: new Date(),
    indicateurs,
    totaux: {
      couvert: compte("couvert"),
      "a-completer": compte("a-completer"),
      "hors-plateforme": compte("hors-plateforme"),
      "selon-actions": compte("selon-actions"),
    },
  };
}
