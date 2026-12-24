import type { NomIcone } from "./icones";

// Ce qui existe et ce qui arrive. Une fonction ne passe dans les disponibles qu'une fois dans l'application :
// le reste de la page ne montre que des fonctions de la première liste.

type Disponible = { nom: string; detail: string; icone: NomIcone; couleur: string };
type AVenir = { nom: string; detail: string };

export const DISPONIBLES: readonly Disponible[] = [
  { nom: "Cours en ligne", detail: "Vidéo, texte, quiz, check-list, livrable corrigé", icone: "cours", couleur: "rose" },
  { nom: "Vente et accès", detail: "Pages de vente, Stripe ou Creem, plusieurs fois", icone: "vente", couleur: "lilas" },
  { nom: "Lives", detail: "Agenda, rappels par e-mail, rediffusions", icone: "agenda", couleur: "bleu" },
  { nom: "Automatisations", detail: "Relances, e-mails, accès donnés ou retirés", icone: "automatisation", couleur: "orange" },
  { nom: "Émargement", detail: "Sur son compte, par lien ou par QR code", icone: "signature", couleur: "menthe" },
  { nom: "Plusieurs formateurs", detail: "Chacun sa salle de visio, ses stagiaires, sa signature", icone: "formateurs", couleur: "vert" },
  { nom: "Documents PDF", detail: "Conventions, convocations, certificats, relevés", icone: "document", couleur: "jaune" },
  { nom: "Jurys", detail: "Convocations, grilles, notes et signatures", icone: "jury", couleur: "rose" },
  { nom: "Suivi Qualiopi", detail: "Les 33 indicateurs et le dossier d'audit", icone: "qualiopi", couleur: "menthe" },
  { nom: "Bilan pédagogique et financier", detail: "Les cadres calculables sont remplis", icone: "courbe", couleur: "bleu" },
];

export const A_VENIR: readonly AVenir[] = [
  { nom: "Signature en ligne des conventions", detail: "Aujourd'hui, le PDF se signe à part" },
  { nom: "Factures dans Pennylane et Qonto", detail: "Un brouillon par entreprise, créé depuis la session. En cours d'essai" },
  { nom: "Reprise depuis un tableur", detail: "Pour arriver avec tous vos stagiaires" },
];
