// Ouverture différée d'un module : une date fixe, ou tant de jours après le début de l'accès de l'élève.
// La même règle sert au programme affiché, à la page de leçon et aux contrôles d'accès (vidéo, fichiers, actions).
// Calculée côté serveur, à l'heure de Paris (TZ=Europe/Paris en production comme en développement).
import { addDays, startOfDay } from "date-fns";

export type ReglageOuverture = { ouvertureJours: number | null; ouvertureLe: Date | null };

// Date d'ouverture du module pour un élève dont l'accès a commencé à `debutAcces` ; null : ouvert dès l'accès.
// En jours : à minuit le jour affiché (sans décalage au changement d'heure). Début d'accès inconnu : compté
// d'aujourd'hui, pour que le module reste fermé plutôt qu'ouvert par erreur.
export function dateOuverture(module: ReglageOuverture, debutAcces: Date | null): Date | null {
  if (module.ouvertureLe) return module.ouvertureLe;
  if (module.ouvertureJours) return startOfDay(addDays(debutAcces ?? new Date(), module.ouvertureJours));
  return null;
}

// Le module est encore fermé : renvoie sa date d'ouverture, sinon null. Un module que l'élève a déjà commencé
// ne se referme jamais (réabonnement qui repart d'un nouveau début d'accès, réglage changé après coup).
export function fermeJusquau(module: ReglageOuverture, debutAcces: Date | null, { dejaCommence = false, maintenant = new Date() } = {}): Date | null {
  if (dejaCommence) return null;
  const date = dateOuverture(module, debutAcces);
  return date && date > maintenant ? date : null;
}

// Début d'accès retenu pour une formation : le plus ancien de ses accès non retirés (même terminés : un réabonnement
// ne remet pas le compteur à zéro).
export function debutAccesFormation(tags: { acces: { debut: Date }[] }[]): Date | null {
  const debuts = tags.flatMap((t) => t.acces.map((a) => a.debut.getTime()));
  return debuts.length ? new Date(Math.min(...debuts)) : null;
}
