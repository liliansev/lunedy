import { dateParis, partiesParis } from "@/lib/heure-paris";

// Planning des passages d'une épreuve (pack Qualiopi, épreuves de certification avec jury) : génération des créneaux en
// série, comme la feuille de logistique de l'organisme (« 9:00, 30 min, 15 min de transition, pause après le 4e »).
// Pur, sans `server-only` : l'écran de génération calcule l'aperçu avec ces mêmes fonctions, l'action serveur écrit ce
// qu'elles rendent, et scripts/qa/jury-creneaux.ts les vérifie.
//
// Heures de Paris : le premier début vient de `dateParis` (jour et heure saisis à Paris), la suite s'ajoute en minutes
// réelles. Jamais de `setHours` : il prendrait le fuseau du serveur (UTC en production). Un jour de changement d'heure,
// chaque créneau dure donc bien sa durée, et son heure de Paris se relit par `partiesParis`.

const MINUTE = 60_000;

export type PauseSerie = {
  // Pause après le n-ième créneau (1 = après le premier)
  apres: number;
  dureeMin: number;
};

export type ParametresSerie = {
  // « 2026-12-03 » et « 09:00 », heure de Paris
  jour: string;
  heureDebut: string;
  nombre: number;
  dureeMin: number;
  // Entre deux candidats (délibération du jury, installation du suivant)
  transitionMin: number;
  // Une pause s'ajoute à la transition qui suit son créneau ; une pause après le dernier créneau ne change rien
  pauses: readonly PauseSerie[];
};

export type Creneau = { debut: Date; fin: Date };

export const ORDRES_SERIE = ["alphabetique", "inscription"] as const;
export type OrdreSerie = (typeof ORDRES_SERIE)[number];

// Une date du calendrier qui existe (« 2026-02-30 » n'existe pas)
export function jourExiste(jour: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return false;
  const d = new Date(`${jour}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === jour;
}

export const heureValide = (heure: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(heure);

// Début suivant = fin du créneau + transition (+ pause éventuelle après ce créneau)
export function genererCreneaux(p: ParametresSerie): Creneau[] {
  if (p.nombre <= 0) return [];
  const pauseApres = new Map<number, number>();
  for (const pause of p.pauses) pauseApres.set(pause.apres, (pauseApres.get(pause.apres) ?? 0) + Math.max(0, pause.dureeMin));
  const creneaux: Creneau[] = [];
  let debut = dateParis(p.jour, p.heureDebut).getTime();
  for (let rang = 1; rang <= p.nombre; rang += 1) {
    const fin = debut + p.dureeMin * MINUTE;
    creneaux.push({ debut: new Date(debut), fin: new Date(fin) });
    debut = fin + (Math.max(0, p.transitionMin) + (pauseApres.get(rang) ?? 0)) * MINUTE;
  }
  return creneaux;
}

// Le dernier créneau finit-il un autre jour (à Paris) que le jour choisi ? L'écran le signale avant d'écrire.
export function depasseLeJour(creneaux: readonly Creneau[], jour: string): boolean {
  const dernier = creneaux.at(-1);
  return dernier !== undefined && partiesParis(new Date(dernier.fin.getTime() - 1)).jour !== jour;
}

const comparerNoms = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base", ignorePunctuation: true });

// Ordre des candidats : alphabétique (nom affiché, sans tenir compte des accents ni de la casse) ou ordre d'inscription
// (`rang`, l'ordre reçu par défaut). Tri stable : à égalité, l'ordre reçu.
export function ordonnerPassages<T extends { nom: string; rang?: number }>(passages: readonly T[], ordre: OrdreSerie): T[] {
  const indexes = passages.map((p, i) => ({ p, i }));
  indexes.sort((a, b) => {
    if (ordre === "alphabetique") {
      const parNom = comparerNoms(a.p.nom, b.p.nom);
      if (parNom !== 0) return parNom;
    } else {
      const parRang = (a.p.rang ?? a.i) - (b.p.rang ?? b.i);
      if (parRang !== 0) return parRang;
    }
    return a.i - b.i;
  });
  return indexes.map(({ p }) => p);
}

// Un créneau par candidat, dans l'ordre choisi ; les candidats au-delà du nombre de créneaux n'en reçoivent pas.
export function attribuerCreneaux<T extends { nom: string; rang?: number }>(
  passages: readonly T[],
  creneaux: readonly Creneau[],
  ordre: OrdreSerie,
): { passage: T; creneau: Creneau }[] {
  return ordonnerPassages(passages, ordre)
    .slice(0, creneaux.length)
    .map((passage, i) => ({ passage, creneau: creneaux[i]! }));
}
