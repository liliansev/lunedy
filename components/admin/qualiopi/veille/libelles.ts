import type { TYPES_VEILLE } from "@/lib/validations/qualiopi";

// Libellés du journal de veille (indicateurs 23, 24 et 25), partagés par la page, le formulaire et le dossier d'audit

type TypeVeille = (typeof TYPES_VEILLE)[number];

export const LIBELLES_TYPE_VEILLE: Record<TypeVeille, string> = {
  REGLEMENTAIRE: "Réglementaire",
  METIERS: "Métiers et compétences",
  PEDAGOGIQUE: "Pédagogie et outils",
};

// Libellés courts du choix du type dans le formulaire (le contrôle segmenté tient sur une ligne au téléphone)
export const LIBELLES_COURTS_TYPE_VEILLE: Record<TypeVeille, string> = {
  REGLEMENTAIRE: "Réglementaire",
  METIERS: "Métiers",
  PEDAGOGIQUE: "Pédagogie",
};

// Indicateur du référentiel couvert par chaque type
export const INDICATEUR_VEILLE: Record<TypeVeille, number> = { REGLEMENTAIRE: 23, METIERS: 24, PEDAGOGIQUE: 25 };

// Ce que l'on suit pour chaque type : aide sous le choix du type dans le formulaire
export const AIDE_TYPE_VEILLE: Record<TypeVeille, string> = {
  REGLEMENTAIRE: "Loi, décrets, Qualiopi, financeurs (Centre Inffo, DREETS, OPCO)",
  METIERS: "Évolutions des métiers et des compétences visés par vos formations",
  PEDAGOGIQUE: "Méthodes, outils numériques, accessibilité, IA en formation",
};
