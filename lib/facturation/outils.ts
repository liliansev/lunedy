import { FINE } from "@/lib/typographie";

// Outils de facturation que l'organisme peut relier (partagé entre navigateur et serveur). En ajouter un : une entrée
// ici et dans l'énumération OutilFacturation du schéma, puis son adaptateur (lib/facturation/pennylane.ts pour modèle).

export const OUTILS = ["PENNYLANE", "QONTO"] as const;
export type Outil = (typeof OUTILS)[number];

type FicheOutil = {
  nom: string;
  accueil: string;
  // Où créer la clé, dit avant les champs
  chemin: string;
  aide: string;
  // Ce que la clé permet, à savoir avant de la coller
  portee: string;
  // La clé vient avec un identifiant : deux champs, réunis par cleComplete
  identifiant: boolean;
  // Un brouillon dont la création n'a pas été confirmée se retrouve par sa référence (Adaptateur.retrouver)
  retrouvable: boolean;
};

export const FICHES: Record<Outil, FicheOutil> = {
  PENNYLANE: {
    nom: "Pennylane",
    accueil: "https://app.pennylane.com",
    chemin: `Dans Pennylane${FINE}: Paramètres, Connectivité, puis Développeurs.`,
    aide: "https://pennylane.readme.io/docs/generating-my-api-token",
    portee: `Donnez-lui l’écriture des clients et des factures clients, rien d’autre${FINE}: customers:all et customer_invoices:all.`,
    identifiant: false,
    retrouvable: true,
  },
  QONTO: {
    nom: "Qonto",
    accueil: "https://app.qonto.com",
    chemin: `Dans Qonto${FINE}: Intégrations et partenariats, puis Clé API.`,
    aide: "https://docs.qonto.com/guides/authentication/api-key",
    portee: `Cette clé donne aussi accès à la lecture de vos comptes${FINE}: Lunedy ne lit que leur nom et leur IBAN.`,
    identifiant: true,
    retrouvable: false,
  },
};

export const STATUTS_FACTURE = ["A_VERIFIER", "BROUILLON", "A_PAYER", "PAYEE"] as const;
export type StatutFacture = (typeof STATUTS_FACTURE)[number];
export const LIBELLES_STATUT_FACTURE: Record<StatutFacture, string> = {
  A_VERIFIER: "À vérifier",
  BROUILLON: "Brouillon",
  A_PAYER: "À payer",
  PAYEE: "Payée",
};

export type CompteBancaire = { iban: string; nom: string };

// Délai de paiement écrit sur le brouillon : l'organisme l'ajuste dans son outil avant de valider
export const JOURS_ECHEANCE = 30;
