import type { NomIcone } from "./icones";

// Ce qui existe et ce qui arrive. Une fonction ne passe dans les disponibles qu'une fois dans l'application :
// le reste de la page ne montre que des fonctions de la première liste.

// La couleur est celle de la rubrique, la même que dans l'application : rose pour les cours, lilas pour la vente,
// menthe pour Qualiopi, bleu pour les jurys, vert pour les personnes, jaune pour l'agenda, orange pour les automatisations.
type Disponible = { nom: string; detail: string; icone: NomIcone; couleur: string; montree?: true };
type AVenir = { nom: string; detail: string };

// « montree » : la page la montre déjà plus haut, elle ne revient pas dans la liste « Et aussi, déjà prêt »
export const DISPONIBLES: readonly Disponible[] = [
  { nom: "Cours en ligne", detail: "Vidéo, texte, quiz, check-list, livrable corrigé", icone: "cours", couleur: "rose", montree: true },
  { nom: "Vente et accès", detail: "Pages de vente, Stripe ou Creem, plusieurs fois", icone: "vente", couleur: "lilas", montree: true },
  { nom: "Émargement", detail: "Sur son compte, par lien ou par QR code", icone: "signature", couleur: "menthe", montree: true },
  { nom: "Conventions et contrats", detail: "Signés en ligne, avec leur page de preuves", icone: "signature", couleur: "menthe", montree: true },
  { nom: "Jurys", detail: "Convocations, grilles, notes et signatures", icone: "jury", couleur: "bleu", montree: true },
  { nom: "Suivi Qualiopi", detail: "Les 33 indicateurs et le dossier d'audit", icone: "qualiopi", couleur: "menthe", montree: true },
  { nom: "Questions sous les leçons", detail: "Votre réponse part aussi par e-mail", icone: "question", couleur: "rose" },
  { nom: "Lives", detail: "Agenda, rappels par e-mail, rediffusions", icone: "agenda", couleur: "jaune" },
  { nom: "Automatisations", detail: "Relances, e-mails, accès donnés ou retirés", icone: "automatisation", couleur: "orange" },
  { nom: "Plusieurs formateurs", detail: "Chacun sa salle de visio, ses stagiaires, sa signature", icone: "formateurs", couleur: "vert", montree: true },
  { nom: "Questionnaires", detail: "Besoins, acquis, satisfaction à chaud et à froid", icone: "questionnaire", couleur: "menthe", montree: true },
  { nom: "Brouillons de facture", detail: "Dans Qonto, depuis la session, un par payeur", icone: "vente", couleur: "lilas" },
  { nom: "Bilan pédagogique et financier", detail: "Les cadres calculables sont remplis", icone: "document", couleur: "menthe" },
  { nom: "Stagiaires actifs", detail: "Et ceux qui ne sont jamais venus, ou ont abandonné", icone: "courbe", couleur: "vert" },
];

export const A_VENIR: readonly AVenir[] = [
  { nom: "Factures dans d'autres outils", detail: "Le même brouillon dans Pennylane, Abby et Sellsy" },
  { nom: "Reprise depuis un tableur", detail: "Pour arriver avec tous vos stagiaires" },
];
