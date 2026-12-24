// Qui édite le site : lu par les mentions légales, la confidentialité et le pied de page.
// Tant qu'une valeur est vide, la page l'affiche « à compléter » et le site refuse de se compiler ouvert (SITE_OUVERT=1).

export type Editeur = { nom: string; forme: string; capital: string; siege: string; siren: string; tva: string; directeur: string };

export const EDITEUR: Editeur | null = {
  nom: "AURA GROUP",
  forme: "Société à responsabilité limitée à associé unique (EURL)",
  capital: "100 €",
  siege: "5 avenue du Maréchal de Lattre de Tassigny, 94600 Choisy-le-Roi",
  siren: "991 735 036 R.C.S. Créteil",
  tva: "FR71991735036",
  directeur: "Lilian Sevoumian",
};

export const CONTACT: string | null = "contact@lunedy.fr";
export const TELEPHONE: string | null = "+33 6 08 11 87 13";

// Entité et adresse relevées dans les conditions de Hostinger (clients de l'Union européenne), section 2 ; téléphone, dans le registre du RIPE
export const HEBERGEUR = {
  nom: "Hostinger International Ltd.",
  adresse: "61 Lordou Vironos Street, 6023 Larnaca, Chypre",
  telephone: "+370 645 03378",
  site: "https://www.hostinger.fr",
};

// Ville et pays du serveur qui porte le site et l'offre hébergée
export const LIEU_DU_SERVEUR: string | null = "à Francfort, en Allemagne";

export const MAJ_LEGALE = "24 décembre 2026";
