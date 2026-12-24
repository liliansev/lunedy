// Date relative, une seule écriture pour tout le produit (liste et fiche des élèves, commentaires de l'élève et de
// l'admin) : « à l’instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 5 jours », « il y a 3 sem. »,
// « il y a 2 mois », « il y a 1 an ». Les jours se comptent au calendrier de Paris (0 aujourd'hui, 1 hier), pas par
// tranches de 24 h. Partagé entre serveur et navigateur.
import { partiesParis } from "@/lib/heure-paris";
import { INSECABLE } from "@/lib/typographie";

const JOUR = 86_400_000;

// `precise` : faux quand la date ne dit qu'un jour (visite stockée à minuit UTC du jour de Paris qu'elle désigne) ;
// une telle date ne donne jamais d'heure inventée, seulement « aujourd’hui ».
export type OptionsIlYa = { precise?: boolean; majuscule?: boolean };

const jourParis = (date: Date, precise: boolean) => (precise ? partiesParis(date).jour : date.toISOString().slice(0, 10));

// Vrai pour une date qui ne dit qu'un jour (visite notée à minuit UTC) : à passer à ilYa avec « precise » faux.
export const auJourPres = (date: Date) => date.getTime() % JOUR === 0;

// Écart en jours de calendrier (heure de Paris) entre une date et maintenant : 0 aujourd'hui, 1 hier.
export function joursCalendaires(date: Date, maintenant = new Date(), precise = true) {
  return Math.round((Date.parse(`${partiesParis(maintenant).jour}T00:00:00Z`) - Date.parse(`${jourParis(date, precise)}T00:00:00Z`)) / JOUR);
}

export function ilYa(date: Date, maintenant = new Date(), { precise = true, majuscule = false }: OptionsIlYa = {}) {
  const texte = ilYaMinuscule(date, maintenant, precise);
  return majuscule ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte;
}

function ilYaMinuscule(date: Date, maintenant: Date, precise: boolean) {
  const jours = joursCalendaires(date, maintenant, precise);
  if (jours <= 0) {
    if (!precise) return "aujourd’hui";
    const minutes = Math.round((maintenant.getTime() - date.getTime()) / 60_000);
    if (minutes < 1) return "à l’instant";
    return minutes < 60 ? `il y a ${minutes}${INSECABLE}min` : `il y a ${Math.floor(minutes / 60)}${INSECABLE}h`;
  }
  if (jours === 1) return "hier";
  if (jours < 14) return `il y a ${jours}${INSECABLE}jours`;
  if (jours < 60) return `il y a ${Math.floor(jours / 7)}${INSECABLE}sem.`;
  if (jours < 365) return `il y a ${Math.floor(jours / 30)}${INSECABLE}mois`;
  const ans = Math.floor(jours / 365);
  return `il y a ${ans}${INSECABLE}an${ans > 1 ? "s" : ""}`;
}
