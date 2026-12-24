import { FINE } from "@/lib/typographie";

// Outils de facturation que l'organisme peut relier (partagé entre navigateur et serveur). En ajouter un : une entrée
// ici et dans l'énumération OutilFacturation du schéma, puis son adaptateur (lib/facturation/pennylane.ts pour modèle).

export const OUTILS = ["PENNYLANE", "QONTO"] as const;
export type Outil = (typeof OUTILS)[number];

type FicheOutil = {
  nom: string;
  accueil: string;
  // Où créer la clé, dit tel quel sous le champ
  champ: string;
  chemin: string;
  aide: string;
  // Ce que la clé permet, à savoir avant de la coller
  portee: string;
};

export const FICHES: Record<Outil, FicheOutil> = {
  PENNYLANE: {
    nom: "Pennylane",
    accueil: "https://app.pennylane.com",
    champ: "Jeton d’API",
    chemin: "Pennylane, Paramètres, Connectivité, Développeurs",
    aide: "https://pennylane.readme.io/docs/generating-my-api-token",
    portee: `Donnez au jeton l’écriture des clients et des factures clients, rien d’autre${FINE}: customers:all et customer_invoices:all.`,
  },
  QONTO: {
    nom: "Qonto",
    accueil: "https://app.qonto.com",
    champ: "Clé d’API",
    chemin: "Qonto, Intégrations et partenariats, Clé API",
    aide: "https://docs.qonto.com/guides/authentication/api-key",
    portee: `Collez l’identifiant et la clé secrète séparés par deux-points. Cette clé donne aussi accès à la lecture de vos comptes${FINE}: Lunedy ne lit que leur nom et leur IBAN.`,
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
