// Qui édite le site : lu par les mentions légales, la confidentialité et le pied de page.
// Tant qu'une valeur est vide, la page l'affiche « à compléter » et le site refuse de se compiler ouvert (SITE_OUVERT=1).

export type Editeur = { nom: string; forme: string; capital: string; siege: string; siren: string; tva: string; directeur: string };

export const EDITEUR: Editeur | null = null;

export const CONTACT: string | null = null;

// Entité et adresse relevées dans les conditions de Hostinger (clients de l'Union européenne), section 2
export const HEBERGEUR = {
  nom: "Hostinger International Ltd.",
  adresse: "61 Lordou Vironos Street, 6023 Larnaca, Chypre",
  site: "https://www.hostinger.fr",
};

// Ville et pays du serveur qui porte le site et l'offre hébergée
export const LIEU_DU_SERVEUR: string | null = null;

export const MAJ_LEGALE = "24 décembre 2026";
