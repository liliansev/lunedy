import { FINE, INSECABLE } from "@/lib/typographie";

// Outils de facturation que l'organisme peut relier (partagé entre navigateur et serveur). En ajouter un : une entrée
// ici et dans l'énumération OutilFacturation du schéma, puis son adaptateur (lib/facturation/pennylane.ts pour modèle).

export const OUTILS = ["PENNYLANE", "QONTO", "ABBY", "SELLSY"] as const;
export type Outil = (typeof OUTILS)[number];

// Outils que l'organisme peut choisir : un outil entre ici après un essai réussi sur un compte de test chez lui. Un outil
// déjà relié continue de marcher sans y être.
export const OUTILS_PROPOSES: readonly [Outil, ...Outil[]] = ["QONTO"];

type FicheOutil = {
  nom: string;
  accueil: string;
  // Où créer la clé, dit avant les champs
  chemin: string;
  aide: string;
  // Droits à donner à la clé, ou ce qu’elle permet : dit avec le chemin, avant les champs
  portee: string;
  // Nom de chaque champ chez l'outil. Avec un identifiant, les deux valeurs sont réunies par cleComplete.
  identifiant: string | null;
  cle: string;
  // Droits qu'une clé refusée n'a sans doute pas ; null quand l'outil n'en propose pas le choix
  droits: string | null;
  // Un brouillon dont la création n'a pas été confirmée se retrouve par sa référence (Adaptateur.retrouver)
  retrouvable: boolean;
};

export const FICHES: Record<Outil, FicheOutil> = {
  PENNYLANE: {
    nom: "Pennylane",
    accueil: "https://app.pennylane.com",
    chemin: `Dans Pennylane${FINE}: Paramètres, Connectivité, puis Développeurs.`,
    aide: "https://pennylane.readme.io/docs/generating-my-api-token",
    portee: `Donnez à la clé l’écriture des clients et des factures clients, rien d’autre${FINE}: customers:all et customer_invoices:all.`,
    identifiant: null,
    cle: "Clé d’API",
    droits: "clients et factures clients, en lecture et en écriture",
    retrouvable: true,
  },
  QONTO: {
    nom: "Qonto",
    accueil: "https://app.qonto.com",
    chemin: `Dans Qonto${FINE}: Intégrations et partenariats, puis Clé API.`,
    aide: "https://docs.qonto.com/guides/authentication/api-key",
    portee: `Cette clé donne aussi accès à la lecture de vos comptes${FINE}: Lunedy ne lit que leur nom et leur IBAN.`,
    identifiant: "Identifiant",
    cle: "Clé secrète",
    droits: null,
    retrouvable: false,
  },
  ABBY: {
    nom: "Abby",
    accueil: "https://app.abby.fr",
    chemin: `Dans Abby${FINE}: Paramètres, Intégrations, puis créez une clé API.`,
    aide: "https://docs.abby.fr/concepts/authentification",
    portee: `Cette clé ouvre tout votre compte Abby${FINE}: Lunedy n’y crée que des clients et des brouillons de facture.`,
    identifiant: null,
    cle: "Clé d’API",
    droits: null,
    retrouvable: false,
  },
  SELLSY: {
    nom: "Sellsy",
    accueil: "https://login.sellsy.com",
    chemin: `Dans Sellsy${FINE}: Réglages, Portail développeur, API${INSECABLE}v2, puis créez un accès de type Personnel.`,
    aide: "https://help.sellsy.com/fr/articles/5876615-types-d-acces-api",
    portee: `Autorisations à cocher${FINE}: sociétés, particuliers et factures en lecture et en écriture, taxes en lecture.`,
    identifiant: "Client ID",
    cle: "Client Secret",
    droits: "sociétés, particuliers et factures en lecture et en écriture, taxes en lecture",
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
