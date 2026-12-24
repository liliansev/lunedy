// Vérifications des règles de l'émargement : fenêtre de signature, formateurs attendus, présences attendues, absences,
// empreintes et jeton du lien. Sans base ni serveur : `pnpm exec tsx --conditions=react-server scripts/qa/emargement.ts`.
// Sortie 1 si un cas échoue (tous les cas sont lancés et comptés).
import assert from "node:assert/strict";
import { empreinteFormateur, empreinteSignature } from "../../lib/qualiopi/emargement";
import {
  absencesParInscription,
  etatCreneau,
  etatFormateurs,
  FENETRE_DEFAUT,
  fenetreSignature,
  lireFenetre,
  raisonNonAttendu,
  refusFenetre,
  traceSuffisant,
} from "../../lib/qualiopi/emargement-regles";
import { creneauDuJeton, jetonCreneau } from "../../lib/qualiopi/lien-emargement";

let echecs = 0;
let reussis = 0;
function cas(nom: string, verification: () => void) {
  try {
    verification();
    reussis += 1;
    console.log(`ok      ${nom}`);
  } catch (erreur) {
    echecs += 1;
    console.error(`ÉCHEC   ${nom}\n`, erreur);
  }
}

const creneau = { debut: new Date("2026-03-02T08:00:00Z"), fin: new Date("2026-03-02T11:00:00Z") };
const a = (heure: string) => new Date(`2026-03-02T${heure}:00Z`);

cas("fenêtre par défaut : 15 minutes avant, 30 minutes après", () => {
  assert.deepEqual(fenetreSignature(creneau, FENETRE_DEFAUT), { ouvre: a("07:45"), ferme: a("11:30") });
  assert.equal(etatCreneau(creneau, false, FENETRE_DEFAUT, a("07:44")), "a_venir");
  assert.equal(etatCreneau(creneau, false, FENETRE_DEFAUT, a("07:45")), "a_signer");
  assert.equal(etatCreneau(creneau, false, FENETRE_DEFAUT, a("11:31")), "manque");
  assert.equal(etatCreneau(creneau, true, FENETRE_DEFAUT, a("11:31")), "signe");
});

cas("fenêtre réglée par l'organisme", () => {
  const fenetre = { avance: 0, marge: 1440 };
  assert.ok(refusFenetre(creneau, fenetre, a("07:59")));
  assert.equal(refusFenetre(creneau, fenetre, new Date("2026-03-03T10:59:00Z")), null);
  assert.ok(refusFenetre(creneau, fenetre, new Date("2026-03-03T11:01:00Z")));
});

cas("réglage absent ou abîmé : délais par défaut", () => {
  assert.deepEqual(lireFenetre(null), FENETRE_DEFAUT);
  assert.deepEqual(lireFenetre({ avance: "x" }), FENETRE_DEFAUT);
});

const lea = { id: "lea", nom: "Léa Petit" };
const marc = { id: "marc", nom: "Marc Roy" };

cas("formateurs du créneau : chacun doit signer", () => {
  const attendus = { formateurs: [lea, marc], explicites: true };
  assert.equal(etatFormateurs(attendus, []).complet, false);
  const un = etatFormateurs(attendus, [{ userId: "lea", nomSigne: "Léa Petit" }]);
  assert.equal(un.complet, false);
  assert.deepEqual(un.restants, [marc]);
  assert.equal(
    etatFormateurs(attendus, [
      { userId: "lea", nomSigne: "Léa Petit" },
      { userId: "marc", nomSigne: "Marc Roy" },
    ]).complet,
    true,
  );
});

cas("formateurs de la session seulement : une signature suffit", () => {
  assert.equal(etatFormateurs({ formateurs: [lea, marc], explicites: false }, [{ userId: "lea", nomSigne: "Léa Petit" }]).complet, true);
});

cas("stagiaire entré après ou sorti avant : pas attendu", () => {
  assert.equal(raisonNonAttendu({ entreeLe: null, sortieLe: null }, creneau), null);
  assert.equal(raisonNonAttendu({ entreeLe: new Date("2026-03-05T08:00:00Z"), sortieLe: null }, creneau), "entree");
  assert.equal(raisonNonAttendu({ entreeLe: null, sortieLe: new Date("2026-02-20T17:00:00Z") }, creneau), "sortie");
});

cas("jour d'entrée et jour de sortie, notés à midi : attendu matin et après-midi", () => {
  const midi = new Date("2026-03-02T11:00:00Z");
  const matin = { debut: new Date("2026-03-02T08:00:00Z"), fin: new Date("2026-03-02T10:30:00Z") };
  const apresMidi = { debut: new Date("2026-03-02T13:00:00Z"), fin: new Date("2026-03-02T16:00:00Z") };
  assert.equal(raisonNonAttendu({ entreeLe: midi, sortieLe: null }, matin), null);
  assert.equal(raisonNonAttendu({ entreeLe: null, sortieLe: midi }, apresMidi), null);
});

cas("absences rangées par inscription", () => {
  const lues = absencesParInscription([
    { inscriptionId: "i1", justifiee: true, motif: "Arrêt de travail" },
    { inscriptionId: "i2", justifiee: false, motif: null },
  ]);
  assert.deepEqual(lues.i1, { etat: "justifiee", motif: "Arrêt de travail" });
  assert.deepEqual(lues.i2, { etat: "non_justifiee", motif: "" });
});

cas("tracé trop simple refusé", () => {
  assert.equal(traceSuffisant("M 10 10 L 11 11"), false);
  assert.equal(traceSuffisant("M 40 90 L 80 40 L 130 160 L 180 90 L 230 50 L 300 100 L 340 60 L 380 120"), true);
});

const signature = { creneauId: "c1", inscriptionId: "i1", trace: "M 1 1", signeLe: a("08:05"), ip: "192.0.2.1", userAgent: "essai" };

cas("empreinte d'un stagiaire : tout champ modifié la change", () => {
  const reference = empreinteSignature(signature);
  assert.equal(empreinteSignature({ ...signature, mode: "COMPTE" }), reference);
  for (const change of [{ mode: "LIEN" as const }, { trace: "M 1 2" }, { signeLe: a("08:06") }, { ip: null }, { inscriptionId: "i2" }])
    assert.notEqual(empreinteSignature({ ...signature, ...change }), reference);
});

cas("empreinte d'un formateur : nom et auteur de la saisie compris", () => {
  const f = { creneauId: "c1", userId: "lea", nomSigne: "Léa Petit", trace: "M 1 1", signeLe: a("11:00"), ip: null, userAgent: null, saisieParId: null };
  assert.notEqual(empreinteFormateur({ ...f, saisieParId: "admin" }), empreinteFormateur(f));
  assert.notEqual(empreinteFormateur({ ...f, nomSigne: "Marc Roy" }), empreinteFormateur(f));
});

cas("jeton du lien : lu tel quel, refusé s'il est modifié", () => {
  const jeton = jetonCreneau("cm123abc");
  assert.equal(creneauDuJeton(jeton), "cm123abc");
  assert.equal(creneauDuJeton(jeton.replace("cm123abc", "cm123abd")), null);
  assert.equal(creneauDuJeton(`${jeton}0`), null);
  assert.equal(creneauDuJeton("cm123abc"), null);
});

console.log(`\n${reussis} réussis, ${echecs} échecs`);
process.exit(echecs ? 1 : 0);
