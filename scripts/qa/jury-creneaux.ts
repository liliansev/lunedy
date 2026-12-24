// Vérifications de la génération des créneaux en série du jury (lib/qualiopi/jury/planning.ts), heures de Paris,
// jours de changement d'heure compris. Sans base ni serveur : `pnpm exec tsx scripts/qa/jury-creneaux.ts`. Le résultat
// ne dépend pas du fuseau de la machine : `TZ=Pacific/Auckland pnpm exec tsx scripts/qa/jury-creneaux.ts` doit rendre
// la même chose. Sortie 1 au premier cas en échec (tous les cas sont lancés et comptés).
import assert from "node:assert/strict";
import { partiesParis } from "../../lib/heure-paris";
import {
  attribuerCreneaux,
  type Creneau,
  depasseLeJour,
  genererCreneaux,
  heureValide,
  jourExiste,
  ordonnerPassages,
  type ParametresSerie,
} from "../../lib/qualiopi/jury/planning";

let echecs = 0;
let reussis = 0;
function cas(nom: string, verification: () => void) {
  try {
    verification();
    reussis += 1;
    console.log(`ok      ${nom}`);
  } catch (erreur) {
    echecs += 1;
    console.error(`ÉCHEC   ${nom}\n${erreur instanceof Error ? erreur.message : String(erreur)}`);
  }
}

// « 09:00-09:30 » à Paris pour chaque créneau
const plagesParis = (creneaux: readonly Creneau[]) => creneaux.map((c) => `${partiesParis(c.debut).heure}-${partiesParis(c.fin).heure}`);
const isoUtc = (creneaux: readonly Creneau[]) => creneaux.map((c) => c.debut.toISOString().slice(0, 16));
const durees = (creneaux: readonly Creneau[]) => creneaux.map((c) => (c.fin.getTime() - c.debut.getTime()) / 60_000);
const serie = (p: Partial<ParametresSerie>): ParametresSerie => ({
  jour: "2026-12-03",
  heureDebut: "09:00",
  nombre: 4,
  dureeMin: 30,
  transitionMin: 15,
  pauses: [],
  ...p,
});

console.log(`Fuseau de la machine : ${Intl.DateTimeFormat().resolvedOptions().timeZone}\n`);

cas("série simple en hiver : 9 h, 30 min, transition 15, pause de 30 min après le 2e", () => {
  const c = genererCreneaux(serie({ pauses: [{ apres: 2, dureeMin: 30 }] }));
  assert.deepEqual(plagesParis(c), ["09:00-09:30", "09:45-10:15", "11:00-11:30", "11:45-12:15"]);
  // Heure d'hiver : Paris = UTC + 1
  assert.deepEqual(isoUtc(c), ["2026-12-03T08:00", "2026-12-03T08:45", "2026-12-03T10:00", "2026-12-03T10:45"]);
  assert.ok(c.every((x) => partiesParis(x.debut).jour === "2026-12-03"));
});

cas("journée du tableur : 8 candidats, 9 h, 30 min, transition 15, pause de 30 min après le 4e", () => {
  const c = genererCreneaux(serie({ nombre: 8, pauses: [{ apres: 4, dureeMin: 30 }] }));
  assert.deepEqual(plagesParis(c), [
    "09:00-09:30",
    "09:45-10:15",
    "10:30-11:00",
    "11:15-11:45",
    "12:30-13:00",
    "13:15-13:45",
    "14:00-14:30",
    "14:45-15:15",
  ]);
  assert.deepEqual(durees(c), [30, 30, 30, 30, 30, 30, 30, 30]);
});

cas("série en été : Paris = UTC + 2", () => {
  const c = genererCreneaux(serie({ jour: "2027-06-15", nombre: 2 }));
  assert.deepEqual(plagesParis(c), ["09:00-09:30", "09:45-10:15"]);
  assert.deepEqual(isoUtc(c), ["2027-06-15T07:00", "2027-06-15T07:45"]);
});

cas("passage à l'heure d'été (dimanche 28 mars 2027) : 9 h reste 9 h à Paris", () => {
  const veille = genererCreneaux(serie({ jour: "2027-03-27", nombre: 2 }));
  const jour = genererCreneaux(serie({ jour: "2027-03-28", nombre: 2 }));
  assert.deepEqual(plagesParis(veille), ["09:00-09:30", "09:45-10:15"]);
  assert.deepEqual(plagesParis(jour), ["09:00-09:30", "09:45-10:15"]);
  // La veille, UTC + 1 ; le jour même, UTC + 2
  assert.deepEqual(isoUtc(veille), ["2027-03-27T08:00", "2027-03-27T08:45"]);
  assert.deepEqual(isoUtc(jour), ["2027-03-28T07:00", "2027-03-28T07:45"]);
});

cas("passage à l'heure d'hiver (dimanche 25 octobre 2026) : 9 h reste 9 h à Paris", () => {
  const veille = genererCreneaux(serie({ jour: "2026-10-24", nombre: 2 }));
  const jour = genererCreneaux(serie({ jour: "2026-10-25", nombre: 2 }));
  assert.deepEqual(plagesParis(veille), ["09:00-09:30", "09:45-10:15"]);
  assert.deepEqual(plagesParis(jour), ["09:00-09:30", "09:45-10:15"]);
  assert.deepEqual(isoUtc(veille), ["2026-10-24T07:00", "2026-10-24T07:45"]);
  assert.deepEqual(isoUtc(jour), ["2026-10-25T08:00", "2026-10-25T08:45"]);
});

cas("série qui enjambe le passage à l'heure d'été : chaque créneau dure ses 30 minutes réelles", () => {
  // 1:00 et 1:45 en heure d'hiver ; 2:00 n'existe pas ce jour-là : le troisième commence à 3:30 en heure d'été
  const c = genererCreneaux(serie({ jour: "2027-03-28", heureDebut: "01:00", nombre: 3 }));
  assert.deepEqual(durees(c), [30, 30, 30]);
  assert.deepEqual(plagesParis(c), ["01:00-01:30", "01:45-03:15", "03:30-04:00"]);
  assert.deepEqual(isoUtc(c), ["2027-03-28T00:00", "2027-03-28T00:45", "2027-03-28T01:30"]);
});

cas("série qui enjambe le passage à l'heure d'hiver : 2:00 à Paris revient deux fois, les durées restent justes", () => {
  const c = genererCreneaux(serie({ jour: "2026-10-25", heureDebut: "01:30", nombre: 4, transitionMin: 0 }));
  assert.deepEqual(durees(c), [30, 30, 30, 30]);
  assert.deepEqual(plagesParis(c), ["01:30-02:00", "02:00-02:30", "02:30-02:00", "02:00-02:30"]);
  assert.deepEqual(isoUtc(c), ["2026-10-24T23:30", "2026-10-25T00:00", "2026-10-25T00:30", "2026-10-25T01:00"]);
});

cas("pauses : cumulées au même rang, ignorées après le dernier créneau", () => {
  const c = genererCreneaux(
    serie({
      nombre: 3,
      dureeMin: 20,
      transitionMin: 10,
      pauses: [
        { apres: 1, dureeMin: 15 },
        { apres: 1, dureeMin: 45 },
        { apres: 3, dureeMin: 60 },
      ],
    }),
  );
  assert.deepEqual(plagesParis(c), ["09:00-09:20", "10:30-10:50", "11:00-11:20"]);
});

cas("transition nulle et aucun candidat", () => {
  assert.deepEqual(plagesParis(genererCreneaux(serie({ nombre: 3, transitionMin: 0 }))), ["09:00-09:30", "09:30-10:00", "10:00-10:30"]);
  assert.deepEqual(genererCreneaux(serie({ nombre: 0 })), []);
});

cas("une série qui finit après minuit est signalée", () => {
  const tard = genererCreneaux(serie({ heureDebut: "22:30", nombre: 3, dureeMin: 30, transitionMin: 15 }));
  assert.equal(depasseLeJour(tard, "2026-12-03"), true);
  // Fin pile à minuit : le créneau tient dans la journée
  const minuit = genererCreneaux(serie({ heureDebut: "23:00", nombre: 2, dureeMin: 30, transitionMin: 0 }));
  assert.equal(depasseLeJour(minuit, "2026-12-03"), false);
  assert.equal(depasseLeJour(genererCreneaux(serie({})), "2026-12-03"), false);
});

cas("dates et heures saisies", () => {
  assert.equal(jourExiste("2026-12-03"), true);
  assert.equal(jourExiste("2028-02-29"), true);
  assert.equal(jourExiste("2026-02-29"), false);
  assert.equal(jourExiste("2026-02-30"), false);
  assert.equal(jourExiste("03/12/2026"), false);
  assert.equal(heureValide("09:00"), true);
  assert.equal(heureValide("23:59"), true);
  assert.equal(heureValide("24:00"), false);
  assert.equal(heureValide("9:00"), false);
});

const candidats = [
  { id: "a", nom: "Zoé Martin", rang: 0 },
  { id: "b", nom: "émilie Durand", rang: 1 },
  { id: "c", nom: "Alain Petit", rang: 2 },
  { id: "d", nom: "Éric Bernard", rang: 3 },
];

cas("ordre alphabétique sans tenir compte des accents ni de la casse, ordre d'inscription", () => {
  assert.deepEqual(
    ordonnerPassages(candidats, "alphabetique").map((p) => p.id),
    ["c", "b", "d", "a"],
  );
  assert.deepEqual(
    ordonnerPassages([...candidats].reverse(), "inscription").map((p) => p.id),
    ["a", "b", "c", "d"],
  );
});

cas("attribution : un créneau par candidat, les suivants restent sans horaire", () => {
  const creneaux = genererCreneaux(serie({ nombre: 3 }));
  const paires = attribuerCreneaux(candidats, creneaux, "alphabetique");
  assert.equal(paires.length, 3);
  assert.deepEqual(
    paires.map((p) => `${p.passage.id} ${partiesParis(p.creneau.debut).heure}`),
    ["c 09:00", "b 09:45", "d 10:30"],
  );
});

console.log(`\n${reussis} cas réussis, ${echecs} en échec`);
if (echecs > 0) process.exit(1);
