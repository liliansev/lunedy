import { FINE, INSECABLE } from "@/lib/typographie";
import type { STATUTS_PERSONNEL, TYPES_DEVELOPPEMENT } from "@/lib/validations/qualiopi";

// Libellés du développement des compétences (indicateur 22), partagés par la fiche, le formulaire et le dossier d'audit

export type StatutPersonnel = (typeof STATUTS_PERSONNEL)[number];
export type TypeDeveloppement = (typeof TYPES_DEVELOPPEMENT)[number];

export const LIBELLES_STATUT: Record<StatutPersonnel, string> = {
  SALARIE: "Salarié",
  DIRIGEANT: "Dirigeant ou indépendant",
  EXTERIEUR: "Intervenant extérieur",
};

// Aide sous le choix du statut : ce que l'indicateur 22 attend de chacun
export const AIDE_STATUT: Record<StatutPersonnel | "aucun", string> = {
  SALARIE: `Entretien dans l’année de l’embauche, puis tous les 4${INSECABLE}ans`,
  DIRIGEANT: `Sa formation continue fait la preuve${FINE}: notez les formations suivies`,
  EXTERIEUR: `Vacataire ou sous-traitant${FINE}: relève de l’indicateur 21, pas du 22`,
  aucun: "Le tableau Qualiopi en déduit ce que l’auditeur attendra",
};

export const LIBELLES_TYPE_DEVELOPPEMENT: Record<TypeDeveloppement, string> = {
  ENTRETIEN_PARCOURS: "Entretien de parcours professionnel",
  ETAT_DES_LIEUX: `État des lieux à 8${INSECABLE}ans`,
  FORMATION: "Formation suivie",
  PRATIQUES: "Échange ou analyse de pratiques",
  AUTRE: "Autre levier de développement",
};

// Libellés courts de la ligne d'informations d'une action
export const LIBELLES_COURTS_TYPE_DEVELOPPEMENT: Record<TypeDeveloppement, string> = {
  ENTRETIEN_PARCOURS: "Entretien de parcours",
  ETAT_DES_LIEUX: "État des lieux",
  FORMATION: "Formation",
  PRATIQUES: "Échange de pratiques",
  AUTRE: "Autre levier",
};

export const EXEMPLE_INTITULE: Record<TypeDeveloppement, string> = {
  ENTRETIEN_PARCOURS: "Entretien de parcours 2026",
  ETAT_DES_LIEUX: `État des lieux des 8${INSECABLE}ans d’ancienneté`,
  FORMATION: `Prévenir les violences sexistes et sexuelles, 7${INSECABLE}h`,
  PRATIQUES: "Analyse de pratiques des formateurs, trimestre 3",
  AUTRE: "Tutorat d’un formateur arrivé en septembre",
};

export const LIBELLE_DETAIL: Record<TypeDeveloppement, string> = {
  ENTRETIEN_PARCOURS: "Compte rendu (facultatif)",
  ETAT_DES_LIEUX: "Compte rendu (facultatif)",
  FORMATION: "Ce qui en ressort (facultatif)",
  PRATIQUES: "Ce qui en ressort (facultatif)",
  AUTRE: "Ce qui en ressort (facultatif)",
};

export const AIDE_DETAIL: Record<TypeDeveloppement, string> = {
  ENTRETIEN_PARCOURS: "Compétences, besoins de formation, souhaits d’évolution, suites",
  ETAT_DES_LIEUX: `Entretiens tenus, formations suivies, progression sur 8${INSECABLE}ans`,
  FORMATION: "Ce qui change dans les formations animées",
  PRATIQUES: "Ce qui change dans sa façon d’animer",
  AUTRE: "Ce que ce levier lui apporte",
};
