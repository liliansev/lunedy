const enClair = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

const ajouter = (depart: Date, jours: number) => new Date(depart.getFullYear(), depart.getMonth(), depart.getDate() + jours);

// Le dimanche de Pâques (calendrier grégorien, calcul de Meeus)
const paques = (annee: number) => {
  const a = annee % 19;
  const siecle = Math.floor(annee / 100);
  const reste = annee % 100;
  const g = Math.floor((8 * siecle + 13) / 25);
  const h = (19 * a + siecle - Math.floor(siecle / 4) - g + 15) % 30;
  const l = (32 + 2 * (siecle % 4) + 2 * Math.floor(reste / 4) - h - (reste % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const rang = h + l - 7 * m + 114;
  return new Date(annee, Math.floor(rang / 31) - 1, (rang % 31) + 1);
};

// Jours fériés de date fixe, en mois et jour ; les autres suivent Pâques : le lundi, l'Ascension, le lundi de Pentecôte
const FIXES = ["1-1", "5-1", "5-8", "7-14", "8-15", "11-1", "11-11", "12-25"];
const APRES_PAQUES = [1, 39, 50];

const ferie = (jour: Date) =>
  FIXES.includes(`${jour.getMonth() + 1}-${jour.getDate()}`) ||
  APRES_PAQUES.some((n) => ajouter(paques(jour.getFullYear()), n).getTime() === ajouter(jour, 0).getTime());

const premier = (depart: Date, pas: number, convient: (jour: Date) => boolean) => {
  let jour = depart;
  while (!convient(jour)) jour = ajouter(jour, pas);
  return enClair.format(jour);
};

// « lundi 4 janvier » : le prochain lundi travaillé, jamais aujourd'hui.
export const prochainLundi = (maintenant = new Date()) => premier(ajouter(maintenant, (8 - maintenant.getDay()) % 7 || 7), 7, (j) => !ferie(j));

// Le jour de la feuille à signer : aujourd'hui, ou le prochain jour travaillé. Une session ne tombe ni un dimanche ni un 25 décembre.
export const jourDeSession = (maintenant = new Date()) => premier(ajouter(maintenant, 0), 1, (j) => j.getDay() % 6 !== 0 && !ferie(j));
