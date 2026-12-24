import type { ImageMetadata } from "astro";
import actifs from "@/assets/ecrans/actifs.webp";
import actifsMobile from "@/assets/ecrans/actifs-mobile.webp";
import automatisation from "@/assets/ecrans/automatisation.webp";
import automatisationMobile from "@/assets/ecrans/automatisation-mobile.webp";
import bilan from "@/assets/ecrans/bilan.webp";
import facturation from "@/assets/ecrans/facturation.webp";
import facturationMobile from "@/assets/ecrans/facturation-mobile.webp";
import lives from "@/assets/ecrans/lives.webp";
import question from "@/assets/ecrans/question.webp";

// Ce qui existe et ce qui arrive. Une fonction ne passe dans les disponibles qu'une fois dans l'application :
// le reste de la page ne montre que des fonctions de la première liste.

// La couleur est celle de la rubrique, la même que dans l'application : rose pour les cours, lilas pour la vente,
// menthe pour Qualiopi, bleu pour les jurys, vert pour les personnes, jaune pour l'agenda, orange pour les automatisations.
type Fonction = { nom: string; detail: string; couleur: string };

// Une fonction est montrée plus haut dans la page (« montree »), ou elle revient dans « Et aussi, déjà prêt » avec sa capture.
// « place » : sa case dans la grille des grands écrans (Fonctions.astro).
type Montree = Fonction & { montree: true };
export type EnPlus = Fonction & { montree?: never; place: Place; ecran: ImageMetadata; ecranMobile?: ImageMetadata; alt: string };
export type Place = "haute" | "large" | "simple";
type Disponible = Montree | EnPlus;
type AVenir = { nom: string; detail: string };

export const DISPONIBLES: readonly Disponible[] = [
  { nom: "Cours en ligne", detail: "Vidéo, texte, quiz, check-list, livrable corrigé", couleur: "rose", montree: true },
  { nom: "Vente et accès", detail: "Pages de vente, Stripe ou Creem", couleur: "lilas", montree: true },
  { nom: "Émargement", detail: "Sur son compte, par lien ou par QR code", couleur: "menthe", montree: true },
  { nom: "Conventions et contrats", detail: "Signés en ligne, avec leur page de preuves", couleur: "menthe", montree: true },
  { nom: "Jurys", detail: "Convocations, grilles, notes et signatures", couleur: "bleu", montree: true },
  { nom: "Suivi Qualiopi", detail: "Les 33 indicateurs et le dossier d'audit", couleur: "menthe", montree: true },
  { nom: "Plusieurs formateurs", detail: "Chacun sa salle de visio, ses stagiaires, sa signature", couleur: "vert", montree: true },
  { nom: "Questionnaires", detail: "Besoins, acquis, satisfaction à chaud et à froid", couleur: "menthe", montree: true },
  {
    nom: "Automatisations",
    detail: "Relances, e-mails, accès donnés ou retirés",
    couleur: "orange",
    place: "haute",
    ecran: automatisation,
    ecranMobile: automatisationMobile,
    alt: "Une automatisation dans Lunedy : quand l'accès à une formation est donné, un tag s'ajoute tout seul.",
  },
  {
    nom: "Brouillons de facture",
    detail: "Dans Qonto, depuis la session, un par payeur",
    couleur: "lilas",
    place: "large",
    ecran: facturation,
    ecranMobile: facturationMobile,
    alt: "La facturation d'une session dans Lunedy : une ligne par payeur, son montant et le bouton « Créer le brouillon ».",
  },
  {
    nom: "Questions sous les leçons",
    detail: "Votre réponse part aussi par e-mail",
    couleur: "rose",
    place: "simple",
    ecran: question,
    alt: "Les questions sous une leçon Lunedy : la question d'une stagiaire, puis la réponse de l'équipe.",
  },
  {
    nom: "Lives",
    detail: "Agenda, rappels par e-mail, rediffusions",
    couleur: "jaune",
    place: "simple",
    ecran: lives,
    alt: "Un live à venir dans Lunedy : sa date, son heure et le bouton « Me rappeler ».",
  },
  {
    nom: "Stagiaires actifs",
    detail: "Et ceux qui ne sont jamais venus, ou ont abandonné",
    couleur: "vert",
    place: "large",
    ecran: actifs,
    ecranMobile: actifsMobile,
    alt: "Les inscrits d'un mois dans Lunedy : 9 actifs, 97 inactifs, 25 jamais venus, 1 abandon, puis les premiers noms de la liste des actifs.",
  },
  {
    nom: "Bilan pédagogique et financier",
    detail: "Les cadres calculables sont remplis",
    couleur: "menthe",
    place: "simple",
    ecran: bilan,
    alt: "Le cadre C du bilan dans Lunedy : l'origine des produits, avec le montant de chaque ligne.",
  },
];

/** Dans l'ordre de la grille et du défilement */
export const EN_PLUS = DISPONIBLES.filter((f): f is EnPlus => !f.montree);

export const A_VENIR: readonly AVenir[] = [
  { nom: "Factures dans d'autres outils", detail: "Le même brouillon dans Pennylane, Abby et Sellsy" },
  { nom: "Reprise depuis un tableur", detail: "Pour arriver avec tous vos stagiaires" },
];
