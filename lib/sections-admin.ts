// Sections à onglets de l'administration. La barre latérale passe de 19 entrées à 9 : les pages d'une même section
// gardent leur adresse et se rejoignent par une rangée d'onglets en tête de page
// (components/admin/onglets-section.tsx), comme « Audience » dans Circle. Une seule source pour la barre (entrée active
// sur toutes les pages de la section) et pour les onglets. Partagé entre serveur et navigateur.

// Compteurs de travail en attente, lus par le layout de l'administration (app/(admin)/admin/layout.tsx)
export type CompteursAdmin = { commentaires?: number; ateliers?: number; suggestions?: number; sessions?: number; reclamations?: number };

export type OngletSection = {
  href: string;
  libelle: string;
  // Travail en attente, dit après le libellé (« Questions 3 ») et lu avec son étiquette par les lecteurs d'écran
  compteur?: keyof CompteursAdmin;
  compteurEtiquette?: (n: number) => string;
};

// `largeur` : celle des pages de la section, pour que le premier onglet s'aligne sur leur titre.
// `aussi` : pages rattachées à la section sans onglet (pages de détail, sous-pages), pour la barre latérale.
export type SectionAdmin = { libelle: string; largeur: "tableau" | "fiche"; onglets: OngletSection[]; aussi?: string[] };

export const SECTIONS_ADMIN = {
  aTraiter: {
    libelle: "À traiter",
    largeur: "fiche",
    onglets: [
      {
        href: "/admin/commentaires",
        libelle: "Questions",
        compteur: "commentaires",
        compteurEtiquette: (n) => (n > 1 ? "questions sans réponse" : "question sans réponse"),
      },
      {
        href: "/admin/ateliers",
        libelle: "Livrables",
        compteur: "ateliers",
        compteurEtiquette: (n) => (n > 1 ? "livrables à corriger" : "livrable à corriger"),
      },
      {
        href: "/admin/sujets",
        libelle: "Sujets proposés",
        compteur: "suggestions",
        compteurEtiquette: (n) => (n > 1 ? "sujets de vidéos à lire" : "sujet de vidéo à lire"),
      },
    ],
  },
  membres: {
    libelle: "Membres",
    largeur: "tableau",
    onglets: [
      { href: "/admin/eleves", libelle: "Élèves" },
      { href: "/admin/groupes", libelle: "Groupes d’accès" },
      { href: "/admin/tags", libelle: "Tags" },
      // Qui suit vraiment sa formation, mois par mois (lib/inscrits-actifs.ts)
      { href: "/admin/actifs", libelle: "Inscrits actifs" },
    ],
  },
  qualiopi: {
    libelle: "Qualiopi",
    largeur: "fiche",
    onglets: [
      { href: "/admin/qualiopi", libelle: "Tableau de bord" },
      {
        href: "/admin/sessions",
        libelle: "Sessions",
        compteur: "sessions",
        compteurEtiquette: (n) => (n > 1 ? "actions à faire dans les sessions" : "action à faire dans les sessions"),
      },
      { href: "/admin/questionnaires", libelle: "Questionnaires" },
      { href: "/admin/grilles", libelle: "Grilles d’évaluation" },
      {
        href: "/admin/reclamations",
        libelle: "Réclamations",
        compteur: "reclamations",
        compteurEtiquette: (n) => (n > 1 ? "réclamations à traiter" : "réclamation à traiter"),
      },
      { href: "/admin/amelioration", libelle: "Amélioration" },
      { href: "/admin/veille", libelle: "Veille" },
    ],
    aussi: ["/admin/jury"],
  },
  reglages: {
    libelle: "Réglages",
    largeur: "fiche",
    onglets: [
      { href: "/admin/reglages", libelle: "Général" },
      // La page d'aide et l'organisme étaient des sections de Général jusqu'au 2026-12-11
      { href: "/admin/reglages/aide", libelle: "Page d’aide" },
      { href: "/admin/reglages/organisme", libelle: "Organisme" },
      { href: "/admin/reglages/facturation", libelle: "Facturation" },
      // Fonctions allumées ou coupées (lib/fonctions-base.ts), 2026-12-10
      { href: "/admin/reglages/fonctions", libelle: "Fonctions" },
      { href: "/admin/equipe", libelle: "Équipe" },
    ],
  },
} satisfies Record<string, SectionAdmin>;

export type CleSection = keyof typeof SECTIONS_ADMIN;

// Adresses qui allument l'entrée de la section dans la barre latérale (toutes ses pages et leurs pages de détail)
export const adressesSection = (cle: CleSection): string[] => {
  const section: SectionAdmin = SECTIONS_ADMIN[cle];
  return [...section.onglets.map((o) => o.href), ...(section.aussi ?? [])];
};

// Section dont `chemin` est un onglet (adresse exacte) ; null ailleurs, pages de détail comprises.
export function sectionDuChemin(chemin: string): { cle: CleSection; section: SectionAdmin } | null {
  for (const [cle, section] of Object.entries(SECTIONS_ADMIN) as [CleSection, SectionAdmin][]) {
    if (section.onglets.some((o) => o.href === chemin)) return { cle, section };
  }
  return null;
}
