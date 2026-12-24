// Vérifications du calcul des grilles du jury (lib/qualiopi/jury/calcul.ts), de l'instantané, des empreintes et du schéma
// de grille. Sans base ni serveur : `pnpm exec tsx scripts/qa/jury-calcul.ts`. Sortie 1 au premier cas en échec (tous les
// cas sont lancés et comptés).
import assert from "node:assert/strict";
import {
  type Bareme,
  BAREME_DEFAUT,
  calculerGrille,
  type CompetenceACalculer,
  ECHELLE_DEFAUT,
  libelleCompetence,
  libelleDecision,
  libelleDecisionCourt,
  libelleNote,
  phraseRegle,
  seuilParDefaut,
  type ValeurNote,
} from "../../lib/qualiopi/jury/calcul";
import { empreinteContenu, empreinteSignatureJury, type NoteScellee } from "../../lib/qualiopi/jury/empreintes";
import {
  baremeInstantane,
  codeCertification,
  type GrilleSource,
  instantaneDepuisGrille,
  libelleCertification,
  lireAutoEvaluation,
  lireInstantane,
} from "../../lib/qualiopi/jury/instantane";
import { FINE } from "../../lib/typographie";
import { baremeSchema, grilleSchema } from "../../lib/validations/jury";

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

// Une compétence de n critères, identifiants `<code>-<i>`
const competence = (code: string, n = 3, seuil: number | null = null): CompetenceACalculer => ({
  id: code,
  code,
  intitule: `Compétence ${code}`,
  seuil,
  criteres: Array.from({ length: n }, (_, i) => ({ id: `${code}-${i + 1}` })),
});
// Calcul au barème par défaut (0, 1, 2, toutes les compétences) ; un autre barème est donné par les cas qui le testent
const juger = (competences: readonly CompetenceACalculer[], notes: Parameters<typeof calculerGrille>[1], bareme: Bareme = BAREME_DEFAUT) =>
  calculerGrille(competences, notes, bareme);
// Notes d'une compétence, dans l'ordre de ses critères
const notesDe = (c: CompetenceACalculer, valeurs: readonly (ValeurNote | null)[]) => Object.fromEntries(c.criteres.map((cr, i) => [cr.id, valeurs[i] ?? null]));
// Grille de 9 compétences × 3 critères, comme le référentiel du tableur
const grille9 = Array.from({ length: 9 }, (_, i) => competence(`C${i + 1}`));
const toutes = (valeur: ValeurNote, grille = grille9) => Object.fromEntries(grille.flatMap((c) => c.criteres.map((cr) => [cr.id, valeur])));

cas("échelle 0, 1, 2 et seuil par défaut (plus de la moitié des points)", () => {
  assert.deepEqual(
    ECHELLE_DEFAUT.map((e) => e.valeur),
    [0, 1, 2],
  );
  assert.equal(libelleNote(1, ECHELLE_DEFAUT), "Partiellement acquis");
  assert.equal(seuilParDefaut(3, 2), 4);
  assert.equal(seuilParDefaut(1, 2), 2);
  assert.equal(seuilParDefaut(5, 2), 6);
});

cas("3 critères à 2, 2, 0 : 4 sur 6, compétence validée", () => {
  const c = competence("C1");
  const r = juger([c], notesDe(c, [2, 2, 0]));
  assert.equal(r.competences[0].score, 4);
  assert.equal(r.competences[0].max, 6);
  assert.equal(r.competences[0].seuil, 4);
  assert.equal(r.competences[0].etat, "validee");
  assert.equal(libelleCompetence(r.competences[0].etat), "Compétence VALIDÉE");
  assert.equal(r.decision, "VALIDE");
  assert.equal(libelleDecision(r, "BLOC"), "Bloc VALIDÉ");
});

cas("3 critères à 1, 1, 1 : 3 sur 6, compétence non validée", () => {
  const c = competence("C1");
  const r = juger([c], notesDe(c, [1, 1, 1]));
  assert.equal(r.competences[0].score, 3);
  assert.equal(r.competences[0].etat, "non_validee");
  assert.equal(libelleCompetence(r.competences[0].etat), "Compétence NON VALIDÉE");
  assert.equal(r.decision, "NON_VALIDE");
  assert.equal(r.aRetravailler, 1);
});

cas("seuil personnalisé : 3 suffit avec un seuil de 3, 4 ne suffit pas avec un seuil de 5", () => {
  const bas = competence("C1", 3, 3);
  assert.equal(juger([bas], notesDe(bas, [1, 1, 1])).competences[0].etat, "validee");
  const haut = competence("C2", 3, 5);
  const r = juger([haut], notesDe(haut, [2, 2, 0]));
  assert.equal(r.competences[0].seuil, 5);
  assert.equal(r.competences[0].etat, "non_validee");
});

cas("grille 9 × 3 : 54 points, tout à 2 donne le bloc validé", () => {
  const r = juger(grille9, toutes(2));
  assert.equal(r.scoreMax, 54);
  assert.equal(r.scoreTotal, 54);
  assert.equal(r.criteresTotal, 27);
  assert.equal(r.competencesTotal, 9);
  assert.equal(r.competencesValidees, 9);
  assert.equal(r.complet, true);
  assert.equal(r.decision, "VALIDE");
  assert.equal(r.decisionPrevue, "VALIDE");
  assert.equal(r.aRetravailler, 0);
});

cas("8 compétences validées sur 9 : « Bloc NON VALIDÉ : 1 compétence à retravailler »", () => {
  const notes = { ...toutes(2), ...notesDe(grille9[4], [1, 1, 0]) };
  const r = juger(grille9, notes);
  assert.equal(r.competencesValidees, 8);
  assert.equal(r.decision, "NON_VALIDE");
  assert.equal(r.aRetravailler, 1);
  assert.equal(r.scoreTotal, 50);
  assert.equal(libelleDecision(r, "BLOC"), `Bloc NON VALIDÉ${FINE}: 1 compétence à retravailler`);
});

cas("pluriel : 2 compétences à retravailler", () => {
  const notes = { ...toutes(2), ...notesDe(grille9[0], [0, 0, 0]), ...notesDe(grille9[8], [1, 1, 1]) };
  const r = juger(grille9, notes);
  assert.equal(r.aRetravailler, 2);
  assert.equal(libelleDecision(r, "BLOC"), `Bloc NON VALIDÉ${FINE}: 2 compétences à retravailler`);
});

cas("grille incomplète : pas de décision, décision prévue indéterminée", () => {
  const notes: Record<string, ValeurNote> = toutes(2);
  delete notes["C3-2"];
  const r = juger(grille9, notes);
  assert.equal(r.complet, false);
  assert.equal(r.decision, null);
  assert.equal(r.decisionPrevue, "INDETERMINEE");
  assert.equal(r.criteresNotes, 26);
  assert.equal(r.competences[2].etat, "en_cours");
  assert.equal(libelleCompetence(r.competences[2].etat), "En cours");
  assert.equal(libelleDecision(r, "BLOC"), "Évaluation en cours");
});

cas("seuil atteint avant la fin : la compétence reste en cours tant qu'un critère manque", () => {
  const c = competence("C1");
  const r = juger([c], notesDe(c, [2, 2, null]));
  assert.equal(r.competences[0].score, 4);
  assert.equal(r.competences[0].etat, "en_cours");
  assert.equal(r.decision, null);
});

cas("inatteignable : 0 et 0 avec un critère restant (au mieux 2 sur un seuil de 4)", () => {
  const c = competence("C1");
  const autre = competence("C2");
  const r = juger([c, autre], notesDe(c, [0, 0, null]));
  assert.equal(r.competences[0].etat, "inatteignable");
  assert.equal(r.competences[1].etat, "en_cours");
  assert.equal(r.decision, null);
  assert.equal(r.decisionPrevue, "NON_VALIDE");
  assert.equal(r.aRetravailler, 1);
  assert.equal(libelleCompetence("inatteignable"), "Compétence NON VALIDÉE");
});

cas("notes étrangères ou hors échelle ignorées, grille vide jamais complète", () => {
  const c = competence("C1");
  const r = juger([c], { ...notesDe(c, [2, 2, 2]), autre: 2, "C1-1": 3 as ValeurNote });
  assert.equal(r.competences[0].criteresNotes, 2);
  assert.equal(r.competences[0].score, 4);
  const vide = juger([], {});
  assert.equal(vide.complet, false);
  assert.equal(vide.decision, null);
});

cas("libellés sans tiret cadratin, espace fine avant le deux-points", () => {
  for (const r of [
    { decision: "VALIDE" as const, aRetravailler: 0 },
    { decision: "NON_VALIDE" as const, aRetravailler: 3 },
    { decision: null, aRetravailler: 0 },
  ]) {
    const libelle = libelleDecision(r, "BLOC");
    assert.ok(!libelle.includes("\u2014"), libelle);
    assert.ok(!/ :/.test(libelle), libelle);
  }
});

// ---------- Instantané ----------

const source: GrilleSource = {
  id: "grille-1",
  version: 3,
  titre: "Grille d’exemple",
  description: null,
  certificationType: "RNCP",
  certificationCode: "12345",
  certificationIntitule: "Concepteur de projets d’automatisation",
  blocCode: "BC02",
  blocIntitule: "Conduire un projet",
  certificateurNom: "Certificateur fictif",
  certificateurSiret: null,
  mentionPied: null,
  bareme: null,
  competences: [
    {
      id: "c2",
      position: 2,
      code: "C2",
      intitule: "Deuxième",
      seuil: null,
      criteres: [
        { id: "c2-b", position: 2, texte: "B" },
        { id: "c2-a", position: 1, texte: "A" },
      ],
    },
    { id: "c1", position: 1, code: "C1", intitule: "Première", seuil: 5, criteres: [{ id: "c1-a", position: 1, texte: "A" }] },
  ],
};

cas("instantané : ordre par position, seuils résolus, échelle copiée, relu à l'identique", () => {
  const figeLe = new Date("2026-11-19T09:00:00.000Z");
  const i = instantaneDepuisGrille(source, figeLe);
  assert.deepEqual(
    i.competences.map((c) => c.code),
    ["C1", "C2"],
  );
  assert.deepEqual(
    i.competences[1].criteres.map((c) => c.id),
    ["c2-a", "c2-b"],
  );
  assert.equal(i.competences[0].seuil, 5);
  assert.equal(i.competences[1].seuil, 3);
  assert.equal(i.echelle.length, 3);
  assert.equal(i.figeLe, "2026-11-19T09:00:00.000Z");
  assert.deepEqual(lireInstantane(JSON.parse(JSON.stringify(i))), i);
  assert.equal(lireInstantane(null), null);
  const erreur = console.error;
  console.error = () => {};
  try {
    assert.equal(lireInstantane({ v: 2 }), null);
    assert.deepEqual(lireAutoEvaluation({ x: 21 }), {});
  } finally {
    console.error = erreur;
  }
  assert.deepEqual(lireAutoEvaluation({ "c1-a": 2 }), { "c1-a": 2 });
  // Le calcul se fait directement sur l'instantané
  const r = juger(i.competences, { "c1-a": 2, "c2-a": 2, "c2-b": 1 });
  assert.equal(r.competences[0].etat, "non_validee");
  assert.equal(r.competences[1].etat, "validee");
});

cas("libellé de la certification : RNCP12345, RS, autre, sans code", () => {
  assert.equal(codeCertification({ type: "RNCP", code: "12345" }), "RNCP12345");
  assert.equal(codeCertification({ type: "RS", code: "5678" }), "RS5678");
  assert.equal(codeCertification({ type: "AUTRE", code: "X-12" }), "X-12");
  assert.equal(codeCertification({ type: "RNCP", code: null }), null);
  assert.equal(libelleCertification({ type: "RNCP", code: "12345", intitule: "Titre" }), "Titre (RNCP12345)");
  assert.equal(libelleCertification({ type: "AUTRE", code: null, intitule: "Titre" }), "Titre");
});

// ---------- Barème réglable ----------

const surCinq: Bareme = {
  echelle: [
    { valeur: 0, libelle: "Absent" },
    { valeur: 3, libelle: "Suffisant" },
    { valeur: 5, libelle: "Maîtrisé" },
  ],
  decision: { regle: "NOMBRE", minimum: 2 },
  objet: "CERTIFICATION",
};

cas("échelle 0, 3, 5 : maximum, seuil par défaut et notes hors échelle", () => {
  const c = competence("C1");
  const r = juger([c], notesDe(c, [5, 3, 0]), { ...surCinq, decision: { regle: "TOUTES" } });
  assert.equal(r.scoreMax, 15);
  assert.equal(r.competences[0].seuil, 8);
  assert.equal(r.competences[0].etat, "validee");
  assert.equal(juger([c], notesDe(c, [5, 4, 0]), surCinq).criteresNotes, 2);
});

cas("règle « nombre » : 2 compétences sur 3 suffisent, puis refus dès que 2 sont perdues", () => {
  const grille = [competence("C1"), competence("C2"), competence("C3")];
  const bonnes = toutes(5, grille);
  const r = juger(grille, { ...bonnes, ...notesDe(grille[2], [0, 0, 0]) }, surCinq);
  assert.equal(r.decision, "VALIDE");
  assert.equal(r.aRetravailler, 1);
  assert.equal(libelleDecision(r, "CERTIFICATION"), "Certification VALIDÉE");
  const perdue = { ...notesDe(grille[0], [0, 0, null]) };
  assert.equal(juger(grille, perdue, surCinq).decisionPrevue, "INDETERMINEE");
  assert.equal(juger(grille, { ...perdue, ...notesDe(grille[1], [0, 0, null]) }, surCinq).decisionPrevue, "NON_VALIDE");
});

cas("règle « total » : la somme décide, même avec une compétence sous son seuil", () => {
  const grille = [competence("C1"), competence("C2")];
  const bareme: Bareme = { ...surCinq, decision: { regle: "TOTAL", minimum: 18 }, objet: "EPREUVE" };
  const notes = { ...notesDe(grille[0], [5, 5, 5]), ...notesDe(grille[1], [3, 0, 0]) };
  assert.equal(juger(grille, notes, bareme).decision, "VALIDE");
  const court = juger(grille, { ...notes, ...notesDe(grille[1], [0, 0, 0]) }, bareme);
  assert.equal(court.decision, "NON_VALIDE");
  assert.equal(libelleDecision(court, "EPREUVE"), `Épreuve NON VALIDÉE${FINE}: 1 compétence à retravailler`);
  assert.equal(juger(grille, notesDe(grille[0], [0, 0, 3]), bareme).decisionPrevue, "INDETERMINEE");
  assert.equal(juger(grille, notesDe(grille[0], [0, 0, 0]), bareme).decisionPrevue, "NON_VALIDE");
});

cas("barème : règles en phrases, échelles refusées", () => {
  assert.equal(phraseRegle(BAREME_DEFAUT), "Le bloc est validé quand toutes les compétences le sont.");
  assert.equal(phraseRegle(surCinq), "La certification est validée quand au moins 2 compétences le sont.");
  assert.equal(libelleDecisionCourt("NON_VALIDE", "EPREUVE"), "Épreuve non validée");
  const echelle = (...valeurs: number[]) => ({ ...surCinq, echelle: valeurs.map((valeur) => ({ valeur, libelle: "Niveau" })) });
  assert.ok(baremeSchema.safeParse(echelle(0, 3, 5)).success);
  for (const refusee of [echelle(0), echelle(0, 0), echelle(2, 1), echelle(0, 21), echelle(0, 1.5), echelle(0, 1, 2, 3, 4, 5, 6)])
    assert.ok(!baremeSchema.safeParse(refusee).success);
});

cas("copie d'avant le barème réglable : règle et mot par défaut, contenu et empreinte inchangés", () => {
  const { decision: _decision, objet: _objet, ...ancienne } = instantaneDepuisGrille(source, new Date("2026-11-19T09:00:00.000Z"));
  const lue = lireInstantane(ancienne)!;
  assert.deepEqual(lue, ancienne);
  assert.deepEqual(baremeInstantane(lue), BAREME_DEFAUT);
  const resultat = { scoreTotal: 0, scoreMax: 6, competencesValidees: 0, competencesTotal: 2, decision: "NON_VALIDE" as const };
  const gele = { passageId: "p1", notes: [], synthese: null, resultat };
  assert.equal(empreinteContenu({ ...gele, instantane: lue }), empreinteContenu({ ...gele, instantane: ancienne }));
});

cas("barème de la grille copié dans l'instantané", () => {
  const i = instantaneDepuisGrille({ ...source, bareme: surCinq });
  assert.deepEqual(baremeInstantane(lireInstantane(JSON.parse(JSON.stringify(i)))!), surCinq);
  assert.throws(() => instantaneDepuisGrille({ ...source, bareme: { echelle: [] } }));
});

// ---------- Empreintes ----------

cas("empreinte du contenu : stable à l'ordre près, sensible à une note, à la synthèse et au passage", () => {
  const instantane = instantaneDepuisGrille(source, new Date("2026-11-19T09:00:00.000Z"));
  const resultat = { scoreTotal: 5, scoreMax: 6, competencesValidees: 1, competencesTotal: 2, decision: "NON_VALIDE" as const };
  const notes: NoteScellee[] = [
    { critereId: "c1-a", valeur: 2, observation: "Bien" },
    { critereId: "c2-a", valeur: 2, observation: null },
    { critereId: "c2-b", valeur: 1, observation: "" },
  ];
  const base = {
    passageId: "p1",
    instantane,
    notes,
    synthese: "Synthèse",
    resultat,
  };
  const e = empreinteContenu(base);
  assert.match(e, /^[0-9a-f]{64}$/);
  // Ordre des notes, ordre des clés de l'instantané (JSONB ne garde pas l'ordre), ligne vide, espaces : sans effet
  const inverserCles = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(inverserCles)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v)
              .reverse()
              .map(([k, x]) => [k, inverserCles(x)]),
          )
        : v;
  const reordonne = {
    ...base,
    instantane: inverserCles(instantane) as typeof instantane,
    notes: [...base.notes].reverse().concat({ critereId: "c9", valeur: null, observation: " " }),
    synthese: " Synthèse ",
  };
  assert.notDeepEqual(Object.keys(reordonne.instantane), Object.keys(instantane));
  assert.equal(empreinteContenu(reordonne), e);
  assert.notEqual(empreinteContenu({ ...base, notes: [{ ...base.notes[0], valeur: 1 }, ...base.notes.slice(1)] }), e);
  assert.notEqual(empreinteContenu({ ...base, synthese: "Autre" }), e);
  assert.notEqual(empreinteContenu({ ...base, passageId: "p2" }), e);
});

cas("empreinte de signature : dépend du rôle, de l'heure et du contenu signé", () => {
  const d = {
    passageId: "p1",
    role: "jure" as const,
    userId: "u1",
    trace: "M 1 1 L 2 2",
    signeLe: new Date("2026-11-19T10:00:00.000Z"),
    ip: "203.0.113.1",
    userAgent: "Navigateur",
    contenuEmpreinte: "a".repeat(64),
  };
  const e = empreinteSignatureJury(d);
  assert.match(e, /^[0-9a-f]{64}$/);
  assert.equal(empreinteSignatureJury({ ...d }), e);
  assert.notEqual(empreinteSignatureJury({ ...d, role: "candidat" }), e);
  assert.notEqual(empreinteSignatureJury({ ...d, signeLe: new Date("2026-11-19T10:00:01.000Z") }), e);
  assert.notEqual(empreinteSignatureJury({ ...d, contenuEmpreinte: "b".repeat(64) }), e);
  assert.notEqual(empreinteSignatureJury({ ...d, ip: null }), e);
});

// ---------- Schéma de grille ----------

const entree = (patch: Record<string, unknown> = {}) => ({
  titre: "Grille",
  certificationType: "RNCP",
  certificationCode: "RNCP 12345",
  certificationIntitule: "Concepteur",
  certificateurSiret: "123 456 789 00012",
  competences: [
    { code: "C1", intitule: "Première", seuil: null, criteres: [{ texte: "Critère un" }, { texte: "Critère deux" }, { texte: "Critère trois" }] },
    { code: "C2", intitule: "Deuxième", criteres: [{ texte: "Critère un" }] },
  ],
  ...patch,
});

cas("schéma : préfixe RNCP retiré, SIRET compacté, champs vides à null", () => {
  const r = grilleSchema.safeParse(entree({ description: "  ", blocCode: "" }));
  assert.ok(r.success, JSON.stringify(r.error?.issues));
  assert.equal(r.data.certificationCode, "12345");
  assert.equal(r.data.certificateurSiret, "12345678900012");
  assert.equal(r.data.description, null);
  assert.equal(r.data.blocCode, null);
  const rs = grilleSchema.safeParse(entree({ certificationType: "RS", certificationCode: "rs5678" }));
  assert.ok(rs.success);
  assert.equal(rs.data.certificationCode, "5678");
  const autre = grilleSchema.safeParse(entree({ certificationType: "AUTRE", certificationCode: "CQP-12" }));
  assert.ok(autre.success);
  assert.equal(autre.data.certificationCode, "CQP-12");
});

cas("schéma : code de certification en lettres, codes de compétence en double, seuil trop haut refusés", () => {
  const chemins = (patch: Record<string, unknown>) => {
    const r = grilleSchema.safeParse(entree(patch));
    assert.equal(r.success, false);
    return r.error!.issues.map((i) => i.path.join("."));
  };
  assert.deepEqual(chemins({ certificationCode: "ABC" }), ["certificationCode"]);
  assert.deepEqual(
    chemins({
      competences: [
        { code: "C1", intitule: "Première", criteres: [{ texte: "Critère un" }] },
        { code: "c1", intitule: "Deuxième", seuil: 3, criteres: [{ texte: "Critère un" }] },
      ],
    }),
    ["competences.1.code", "competences.1.seuil"],
  );
  assert.deepEqual(chemins({ competences: [] }), ["competences"]);
  assert.deepEqual(chemins({ competences: [{ code: "C1", intitule: "Première", criteres: [] }] }), ["competences.0.criteres"]);
});

console.log(`\n${reussis} cas réussis, ${echecs} en échec`);
if (echecs > 0) process.exit(1);
