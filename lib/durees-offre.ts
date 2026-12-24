import { INSECABLE } from "@/lib/typographie";

// Durée d'un accès donné par une offre (DureeOffre, 2026-12-05) : en jours, par groupe d'accès de l'offre. Sans durée,
// l'accès n'a pas de fin. Partagé entre l'admin (étape Accès de l'offre), la boutique de l'élève et lib/acces.ts.
export const DUREE_JOURS_MAX = 3650;

// Durées proposées dans l'admin ; « 4 semaines » (28 jours) et « 1 mois » (30 jours) sont deux choix.
export const DUREES_PROPOSEES = [7, 14, 28, 30, 60, 90, 180, 365] as const;

// « 4 semaines », « 3 mois », « 1 an », sinon « 45 jours ».
export function libelleDuree(jours: number) {
  if (jours % 365 === 0) return `${jours / 365}${INSECABLE}an${jours > 365 ? "s" : ""}`;
  if (jours % 30 === 0) return `${jours / 30}${INSECABLE}mois`;
  if (jours % 7 === 0) return `${jours / 7}${INSECABLE}semaine${jours > 7 ? "s" : ""}`;
  return `${jours}${INSECABLE}jour${jours > 1 ? "s" : ""}`;
}
