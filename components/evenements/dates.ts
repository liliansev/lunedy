import { differenceInCalendarDays, format } from "date-fns";
import { fr } from "date-fns/locale";

// Écritures des dates et heures des lives, communes à la liste, au calendrier et à l'admin. Heure du serveur
// (Europe/Paris) : à n'appeler que côté serveur. L'heure s'écrit « 18:30 » partout, en mono à l'affichage.
export const heure = (d: Date) => format(d, "HH:mm");
export const horaire = (debut: Date, fin: Date) => `${heure(debut)} – ${heure(fin)}`;
// « jeudi 29 octobre »
export const jourComplet = (d: Date) => format(d, "EEEE d MMMM", { locale: fr });

// Surtitre d'un live à venir : « Aujourd'hui », « Demain », « Dans 3 jours ».
export function bientot(debut: Date, maintenant = new Date()) {
  const jours = differenceInCalendarDays(debut, maintenant);
  if (jours <= 0) return "Aujourd’hui";
  if (jours === 1) return "Demain";
  return `Dans ${jours} jours`;
}
