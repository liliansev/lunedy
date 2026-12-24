// Dates et nombres de l'espace élève, toujours à l'heure de Paris (le serveur et l'élève peuvent ne pas l'être).
// Partagé entre serveur et navigateur. Ce qui se compte se pose en chiffres tabulaires par l'appelant (Mesure, classe donnee).

import { formaterMinutes } from "@/lib/duree";
import { dateInsecable, INSECABLE, premierDuMois } from "@/lib/typographie";

const PARIS = "Europe/Paris";
const JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "numeric", month: "short" });
const JOUR_MOIS_AN = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "numeric", month: "short", year: "numeric" });
const JOUR_LONG = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "long", day: "numeric", month: "long" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, year: "numeric" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// « 2 oct. », « 30 sept. » ; l'année s'ajoute hors de l'année en cours (« 30 sept. 2025 »).
export function dateCourte(date: Date, maintenant = new Date()) {
  return premierDuMois(ANNEE.format(date) === ANNEE.format(maintenant) ? JOUR_MOIS.format(date) : JOUR_MOIS_AN.format(date));
}

// « jeudi 31 octobre », le jour lié à son mois (jamais « 31 / octobre » en fin de ligne)
export const dateLongue = (date: Date) => dateInsecable(premierDuMois(JOUR_LONG.format(date)));

// « 18:30 »
export const heure = (date: Date) => HEURE.format(date);

// « Aujourd’hui », « Demain », « Dans 3 jours » (jours du calendrier de Paris)
const JOUR_ISO = new Intl.DateTimeFormat("en-CA", { timeZone: PARIS });
export function bientot(date: Date, maintenant = new Date()) {
  const jour = (d: Date) => {
    const [a, m, j] = JOUR_ISO.format(d).split("-").map(Number);
    return Date.UTC(a, m - 1, j);
  };
  const ecart = Math.round((jour(date) - jour(maintenant)) / 86_400_000);
  if (ecart <= 0) return "Aujourd’hui";
  if (ecart === 1) return "Demain";
  return `Dans ${ecart} jours`;
}

// Fin d'une fenêtre, sans ambiguïté après minuit : « 17:30 », « cette nuit, 00:30 », « 26 déc. à 09:00 »
export function jusqua(date: Date, maintenant = new Date()) {
  const jours = bientot(date, maintenant);
  if (jours === "Aujourd’hui") return `jusqu’à ${heure(date)}`;
  if (jours === "Demain" && Number(heure(date).slice(0, 2)) < 5) return `jusqu’à cette nuit, ${heure(date)}`;
  return `jusqu’au ${dateCourte(date, maintenant)} à ${heure(date)}`;
}

// « 1 module », « 17 modules »
export const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

// Un groupe qui ne se coupe pas (« Leçon 1 sur 3 », « 5 h 56 de vidéo ») : ses espaces deviennent insécables.
export const insecable = (texte: string) => texte.replace(/ /g, INSECABLE);

// Méta et surtitres (« 17 modules · 94 leçons · 5 h 56 de vidéo ») : groupes séparés par un point médian qui reste
// au bout de la ligne ; une ligne trop longue ne se coupe qu'après un « · », jamais dans un groupe (REGRESSION-eleve-3).
export function suite(...groupes: (string | null | undefined | false)[]) {
  return groupes.filter(Boolean).join(`${INSECABLE}· `);
}

// « 94 leçons · 13 h 39 de vidéo » : la mesure d'une formation, la même sur sa page et dans « Ce qui est inclus » d'une
// vitrine (REGRESSION-eleve-6). Sur une ligne au téléphone : les modules se voient dans le programme, les jalons aussi.
// La durée est celle des vidéos publiées et le dit. Une ligne trop longue se coupe après un « · », jamais dans un
// groupe. Les nombres se posent en chiffres tabulaires par Mesure (components/eleve/mesure.tsx).
export function metaFormation(lecons: number, dureeVideo: number) {
  const duree = formaterMinutes(dureeVideo);
  return suite(pluriel(lecons, "leçon"), duree ? insecable(`${duree} de vidéo`) : null);
}
