import { FINE } from "@/lib/typographie";

// Calcul des grilles d'évaluation du jury (épreuves de certification, pack Qualiopi). Pur, sans `server-only` : le client
// l'importe pour les totaux en direct pendant la notation, le seed et scripts/qa/jury-calcul.ts le lancent avec tsx.
// Règles :
// - chaque critère se note sur l'échelle de la grille (par défaut 0 non acquis, 1 partiellement acquis, 2 acquis) ;
// - une compétence est validée quand tous ses critères sont notés et que son score atteint son seuil (par défaut, plus
//   de la moitié des points) ; elle est « inatteignable » quand même la note la plus haute partout sur les critères
//   restants ne suffirait plus ;
// - la décision suit la règle de la grille : toutes les compétences validées (par défaut), un nombre minimum de
//   compétences validées, ou un total de points. Elle n'est définitive que si toute la grille est notée.
// Échelle, règle et mot employé (« Bloc », « Certification », « Épreuve ») forment le barème, propre à chaque grille
// (GrilleEvaluation.bareme, vide : BAREME_DEFAUT) et figé avec elle dans l'instantané de l'épreuve.

// Un entier de l'échelle de la grille, de 0 à NOTE_PLAFOND
export type ValeurNote = number;
export type NiveauEchelle = { valeur: ValeurNote; libelle: string };
export type RegleDecision = { regle: "TOUTES" } | { regle: "NOMBRE"; minimum: number } | { regle: "TOTAL"; minimum: number };
export type ObjetEvalue = "BLOC" | "CERTIFICATION" | "EPREUVE";
export type Bareme = { echelle: readonly NiveauEchelle[]; decision: RegleDecision; objet: ObjetEvalue };

// Bornes communes (validation, contrainte CHECK de NotePassage.valeur)
export const NOTE_PLAFOND = 20;
export const NIVEAUX_MIN = 2;
export const NIVEAUX_MAX = 6;

export const ECHELLE_DEFAUT: readonly NiveauEchelle[] = [
  { valeur: 0, libelle: "Non acquis" },
  { valeur: 1, libelle: "Partiellement acquis" },
  { valeur: 2, libelle: "Acquis" },
];
export const BAREME_DEFAUT: Bareme = { echelle: ECHELLE_DEFAUT, decision: { regle: "TOUTES" }, objet: "BLOC" };

export const estValeurNote = (v: unknown): v is ValeurNote => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= NOTE_PLAFOND;
export const dansEchelle = (v: ValeurNote, echelle: readonly NiveauEchelle[]): boolean => echelle.some((e) => e.valeur === v);
export const noteMax = (echelle: readonly NiveauEchelle[]): number => Math.max(...echelle.map((e) => e.valeur));
// Une note hors de l'échelle (donnée abîmée) s'affiche telle quelle plutôt que sous un libellé inventé
export const libelleNote = (v: ValeurNote, echelle: readonly NiveauEchelle[]): string => echelle.find((e) => e.valeur === v)?.libelle ?? String(v);

// Plus de la moitié des points : 3 critères notés sur 2, 6 points, seuil 4
export const seuilParDefaut = (nbCriteres: number, max: number): number => Math.floor((nbCriteres * max) / 2) + 1;

export type EtatCompetence = "validee" | "non_validee" | "en_cours" | "inatteignable";
export type ResultatCompetence = {
  id: string;
  code: string;
  score: number;
  max: number;
  seuil: number;
  criteresNotes: number;
  criteresTotal: number;
  etat: EtatCompetence;
};
export type ResultatGrille = {
  competences: ResultatCompetence[];
  scoreTotal: number;
  scoreMax: number;
  competencesValidees: number;
  competencesTotal: number;
  criteresNotes: number;
  criteresTotal: number;
  complet: boolean;
  // Définitive : seulement quand tout est noté
  decision: "VALIDE" | "NON_VALIDE" | null;
  // En cours : NON_VALIDE dès que la règle de décision ne peut plus être satisfaite
  decisionPrevue: "VALIDE" | "NON_VALIDE" | "INDETERMINEE";
  // Compétences non validées ou inatteignables
  aRetravailler: number;
};

export type CompetenceACalculer = { id: string; code: string; intitule: string; seuil: number | null; criteres: readonly { id: string }[] };

export function calculerGrille(
  competences: readonly CompetenceACalculer[],
  notes: Readonly<Record<string, ValeurNote | null | undefined>>,
  bareme: Bareme,
): ResultatGrille {
  const plafond = noteMax(bareme.echelle);
  const resultats = competences.map((c): ResultatCompetence => {
    const criteresTotal = c.criteres.length;
    let score = 0;
    let criteresNotes = 0;
    for (const critere of c.criteres) {
      const note = notes[critere.id];
      if (note == null || !dansEchelle(note, bareme.echelle)) continue;
      score += note;
      criteresNotes += 1;
    }
    const max = plafond * criteresTotal;
    const seuil = c.seuil ?? seuilParDefaut(criteresTotal, plafond);
    const restants = criteresTotal - criteresNotes;
    const etat: EtatCompetence =
      restants === 0 ? (score >= seuil ? "validee" : "non_validee") : score + plafond * restants < seuil ? "inatteignable" : "en_cours";
    return { id: c.id, code: c.code, score, max, seuil, criteresNotes, criteresTotal, etat };
  });

  const somme = (cle: "score" | "max" | "criteresNotes" | "criteresTotal") => resultats.reduce((total, r) => total + r[cle], 0);
  const criteresTotal = somme("criteresTotal");
  const criteresNotes = somme("criteresNotes");
  const competencesValidees = resultats.filter((r) => r.etat === "validee").length;
  const aRetravailler = resultats.filter((r) => r.etat === "non_validee" || r.etat === "inatteignable").length;
  // Une grille sans critère n'est jamais complète : rien ne se valide à vide
  const complet = criteresTotal > 0 && criteresNotes === criteresTotal;
  const scoreTotal = somme("score");
  const regle = bareme.decision;
  // Ce que la règle demande, ce qui est obtenu, et le mieux que les critères restants permettent encore
  const requis = regle.regle === "TOUTES" ? resultats.length : regle.minimum;
  const obtenu = regle.regle === "TOTAL" ? scoreTotal : competencesValidees;
  const possible = regle.regle === "TOTAL" ? scoreTotal + plafond * (criteresTotal - criteresNotes) : resultats.length - aRetravailler;
  const decision = complet ? (obtenu >= requis ? "VALIDE" : "NON_VALIDE") : null;
  const decisionPrevue = decision ?? (possible < requis ? "NON_VALIDE" : "INDETERMINEE");

  return {
    competences: resultats,
    scoreTotal,
    scoreMax: somme("max"),
    competencesValidees,
    competencesTotal: resultats.length,
    criteresNotes,
    criteresTotal,
    complet,
    decision,
    decisionPrevue,
    aRetravailler,
  };
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

const OBJETS: Record<ObjetEvalue, { nom: string; accord: string; complement: string }> = {
  BLOC: { nom: "Bloc", accord: "", complement: "le bloc est validé" },
  CERTIFICATION: { nom: "Certification", accord: "e", complement: "la certification est validée" },
  EPREUVE: { nom: "Épreuve", accord: "e", complement: "l’épreuve est validée" },
};
export const LIBELLES_OBJET: Record<ObjetEvalue, string> = { BLOC: "Bloc", CERTIFICATION: "Certification", EPREUVE: "Épreuve" };

// « Bloc VALIDÉ », « Certification NON VALIDÉE : 2 compétences à retravailler » (espace fine avant le deux-points)
export function libelleDecision(r: Pick<ResultatGrille, "decision" | "aRetravailler">, objet: ObjetEvalue): string {
  const { nom, accord } = OBJETS[objet];
  if (r.decision === null) return "Évaluation en cours";
  if (r.decision === "VALIDE") return `${nom} VALIDÉ${accord.toUpperCase()}`;
  const refus = `${nom} NON VALIDÉ${accord.toUpperCase()}`;
  return r.aRetravailler > 0 ? `${refus}${FINE}: ${pluriel(r.aRetravailler, "compétence")} à retravailler` : refus;
}

// « Bloc validé », « Épreuve non validée » : dans une phrase, un tableau, un en-tête
export function libelleDecisionCourt(decision: "VALIDE" | "NON_VALIDE", objet: ObjetEvalue): string {
  const { nom, accord } = OBJETS[objet];
  return `${nom} ${decision === "VALIDE" ? "" : "non "}validé${accord}`;
}

// La règle en une phrase (document signé, éditeur de grille) : « Le bloc est validé quand toutes les compétences le sont. »
export function phraseRegle(bareme: Pick<Bareme, "decision" | "objet">): string {
  const debut = OBJETS[bareme.objet].complement;
  const sujet = debut.charAt(0).toUpperCase() + debut.slice(1);
  const d = bareme.decision;
  if (d.regle === "TOUTES") return `${sujet} quand toutes les compétences le sont.`;
  if (d.regle === "NOMBRE") return `${sujet} quand au moins ${pluriel(d.minimum, "compétence")} ${d.minimum > 1 ? "le sont" : "l’est"}.`;
  return `${sujet} à partir de ${pluriel(d.minimum, "point")} au total.`;
}

// À l'écran, sans capitales : « Bloc non validé : 2 compétences à retravailler ». Les capitales restent au PDF.
export function libelleDecisionEcran(r: Pick<ResultatGrille, "decision" | "aRetravailler">, objet: ObjetEvalue): string {
  if (r.decision === null) return "Évaluation en cours";
  const court = libelleDecisionCourt(r.decision, objet);
  return r.decision === "NON_VALIDE" && r.aRetravailler > 0 ? `${court}${FINE}: ${pluriel(r.aRetravailler, "compétence")} à retravailler` : court;
}

// À l'écran, sous le nom de la compétence, qui n'a pas à se répéter
export function libelleCompetenceEcran(r: Pick<ResultatCompetence, "etat" | "criteresNotes">): "Validée" | "Non validée" | "En cours" | "À noter" {
  if (r.etat === "validee") return "Validée";
  if (r.etat === "non_validee" || r.etat === "inatteignable") return "Non validée";
  return r.criteresNotes ? "En cours" : "À noter";
}

// Une compétence inatteignable ne peut plus être validée : elle se dit déjà non validée
export function libelleCompetence(etat: EtatCompetence): "Compétence VALIDÉE" | "Compétence NON VALIDÉE" | "En cours" {
  if (etat === "validee") return "Compétence VALIDÉE";
  if (etat === "non_validee" || etat === "inatteignable") return "Compétence NON VALIDÉE";
  return "En cours";
}
