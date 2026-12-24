// Raccourcis de navigation (« G puis … »), une seule source pour les liens de la barre latérale, qui les montrent en
// infobulle (components/liens-navigation.tsx), et pour leur déclaration dans chaque espace
// (components/raccourcis/raccourcis-espace.tsx), qui les sert aussi dans la leçon (sans barre latérale).

import type { CleFonction, Fonctions } from "@/lib/fonctions-base";

export type RaccourciNavigation = { touches: string; href: string; libelle: string };
// `fonction` : le raccourci n'existe que quand cette fonction est allumée (lib/fonctions-base.ts)
type RaccourciDeclare = RaccourciNavigation & { fonction?: CleFonction };

export const NAVIGATION_ELEVE = {
  accueil: { touches: "g a", href: "/", libelle: "Accueil" },
  lives: { touches: "g l", href: "/evenements", libelle: "Lives", fonction: "lives" },
} satisfies Record<string, RaccourciDeclare>;

export const NAVIGATION_ADMIN = {
  accueil: { touches: "g a", href: "/admin", libelle: "Accueil" },
  eleves: { touches: "g e", href: "/admin/eleves", libelle: "Élèves" },
  formations: { touches: "g f", href: "/admin/formations", libelle: "Formations" },
  lives: { touches: "g l", href: "/admin/evenements", libelle: "Lives", fonction: "lives" },
  questions: { touches: "g q", href: "/admin/commentaires", libelle: "Questions" },
} satisfies Record<string, RaccourciDeclare>;

// Raccourcis d'un espace, sans ceux d'une fonction coupée
export function raccourcisActifs(navigation: Record<string, RaccourciDeclare>, fonctions: Fonctions): RaccourciNavigation[] {
  return Object.values(navigation)
    .filter((r) => !r.fonction || fonctions[r.fonction])
    .map(({ touches, href, libelle }) => ({ touches, href, libelle }));
}

// Raccourci d'un lien de la barre, d'après son adresse (les liens de la barre sont écrits ailleurs).
export function raccourciDuLien(espace: "eleve" | "admin", href: string) {
  const liste: RaccourciDeclare[] = Object.values(espace === "eleve" ? NAVIGATION_ELEVE : NAVIGATION_ADMIN);
  return liste.find((r) => r.href === href)?.touches;
}

// Touches d'une page de leçon (components/lecon/raccourcis-lecon.tsx), lues aussi par les infobulles de ses boutons.
export const TOUCHES_LECON = { suivante: "shift+n", precedente: "shift+p", formation: "g f", terminee: "t" } as const;
