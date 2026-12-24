import { joursCalendaires } from "@/lib/date-relative";
import { INSECABLE } from "@/lib/typographie";
import type { ORIGINES_AMELIORATION, ORIGINES_RECLAMATION, STATUTS_AMELIORATION, STATUTS_RECLAMATION } from "@/lib/validations/qualiopi";

// Libellés des réclamations et des actions d'amélioration, partagés par l'admin et la page /reclamation du stagiaire.

export const LIBELLES_ORIGINE_RECLAMATION: Record<(typeof ORIGINES_RECLAMATION)[number], string> = {
  stagiaire: "Stagiaire",
  entreprise: "Entreprise",
  financeur: "Financeur",
  formateur: "Formateur",
  autre: "Autre",
};

export const LIBELLES_STATUT_RECLAMATION: Record<(typeof STATUTS_RECLAMATION)[number], string> = {
  OUVERTE: "Ouverte",
  EN_COURS: "En cours",
  TRAITEE: "Traitée",
};

export const LIBELLES_ORIGINE_AMELIORATION: Record<(typeof ORIGINES_AMELIORATION)[number], string> = {
  reclamation: "Réclamation",
  satisfaction: "Questionnaires",
  audit: "Audit",
  veille: "Veille",
  equipe: "Équipe",
};

export const LIBELLES_STATUT_AMELIORATION: Record<(typeof STATUTS_AMELIORATION)[number], string> = {
  A_FAIRE: "À faire",
  EN_COURS: "En cours",
  FAITE: "Faite",
};

export const libelleOrigineReclamation = (o: string) => LIBELLES_ORIGINE_RECLAMATION[o as keyof typeof LIBELLES_ORIGINE_RECLAMATION] ?? o;
export const libelleOrigineAmelioration = (o: string) => LIBELLES_ORIGINE_AMELIORATION[o as keyof typeof LIBELLES_ORIGINE_AMELIORATION] ?? o;

// Variante de pastille d'un statut (components/ui/badge.tsx) : ouverte en orange (à traiter), en cours neutre, traitée en vert
export const BADGE_STATUT_RECLAMATION = { OUVERTE: "attention", EN_COURS: "neutre", TRAITEE: "valide" } as const;
export const BADGE_STATUT_AMELIORATION = { A_FAIRE: "attention", EN_COURS: "neutre", FAITE: "valide" } as const;

// Délai de traitement d'une réclamation, en jours de calendrier de Paris (« le jour même », « en 3 jours »)
export function delaiTraitement(creee: Date, traitee: Date) {
  const jours = joursCalendaires(creee, traitee);
  if (jours <= 0) return "le jour même";
  return `en ${jours}${INSECABLE}jour${jours > 1 ? "s" : ""}`;
}
