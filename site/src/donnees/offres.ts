// Source unique des prix : la section Tarifs, la ligne du haut de page et les questions lisent ce fichier.
// Hors taxes, en euros. Grille Formation et Qualiopi, installation, maintenance et support : fixés le 24 décembre 2026.

import { LIEU_DU_SERVEUR } from "./editeur";

export type CleOffre = "formation" | "qualiopi";

export type Palier = { jusqua: number; formation: number; qualiopi: number };

export const PALIERS: readonly Palier[] = [
  { jusqua: 50, formation: 39, qualiopi: 89 },
  { jusqua: 200, formation: 79, qualiopi: 199 },
  { jusqua: 500, formation: 149, qualiopi: 349 },
  { jusqua: 1000, formation: 249, qualiopi: 499 },
  { jusqua: 2000, formation: 349, qualiopi: 699 },
];

// Ligne choisie à l'arrivée dans le tableau
export const PALIER_PAR_DEFAUT = 0;

// À l'année : dix mois payés sur douze
export const MOIS_PAYES_A_LANNEE = 10;

export const OFFRES: Record<CleOffre, { nom: string; pour: string; compris: readonly string[] }> = {
  formation: {
    nom: "Formation",
    pour: "Cours seulement",
    compris: [
      "Cours, vidéos, quiz, livrables et progression",
      "Pages de vente, paiement et accès",
      "Lives, relances et attestations",
      "Votre nom, votre logo, votre couleur",
    ],
  },
  qualiopi: {
    nom: "Qualiopi",
    pour: "Certifié, ou en passe de l'être",
    compris: [
      "Tout ce que contient l'offre Formation",
      "Sessions, émargement, conventions et convocations",
      "Questionnaires, réclamations et tableau des 33 indicateurs",
      "Espace formateur, jurys, bilan pédagogique et financier",
    ],
  },
};

export const HEBERGEMENT_COMPREND = `Hébergement${LIEU_DU_SERVEUR ? ` ${LIEU_DU_SERVEUR}` : ""}, mises à jour, sauvegardes et réponse par e-mail compris. Sans engagement.`;

// Lunedy sur le serveur du client. Installé par lui : gratuit. Installé par nous : un prix une fois, puis la maintenance
// chaque mois (vérification et garantie de fonctionnement, pas de support), jusqu'à ce nombre d'actifs, puis sur devis.
export const INSTALLATION = { prix: 2900, maintenance: 190, jusqua: 500 };

// En option, en plus de la maintenance
export const SUPPORT = { prix: 590, delai: "24 h" };

export const PREMIER_PRIX = Math.min(...PALIERS.map((p) => p.formation));
export const PREMIER_PRIX_QUALIOPI = Math.min(...PALIERS.map((p) => p.qualiopi));

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export const euros = (n: number) => `${nombre.format(n)} €`;
export const enChiffres = (n: number) => nombre.format(n);
