import { FINE } from "@/lib/typographie";

// Calcul des grilles d'évaluation du jury (épreuves de certification, pack Qualiopi). Pur, sans `server-only` : le client
// l'importe pour les totaux en direct pendant la notation, le seed et scripts/qa/jury-calcul.ts le lancent avec tsx.
// Règles :
// - chaque critère se note 0 (non acquis), 1 (partiellement acquis) ou 2 (acquis) ;
// - une compétence est validée quand tous ses critères sont notés et que son score atteint son seuil (par défaut, la
//   moitié des points plus un) ; elle est « inatteignable » quand même des 2 partout sur les critères restants ne
//   suffiraient plus ;
// - le bloc est VALIDÉ seulement si toute la grille est notée et toutes les compétences validées.

export type ValeurNote = 0 | 1 | 2;
export type LibelleNote = "Non acquis" | "Partiellement acquis" | "Acquis";

export const NOTE_MAX = 2;
export const ECHELLE_JURY: readonly { valeur: ValeurNote; libelle: LibelleNote }[] = [
  { valeur: 0, libelle: "Non acquis" },
  { valeur: 1, libelle: "Partiellement acquis" },
  { valeur: 2, libelle: "Acquis" },
];

export const estValeurNote = (v: unknown): v is ValeurNote => v === 0 || v === 1 || v === 2;
export const libelleNote = (v: ValeurNote): LibelleNote => ECHELLE_JURY[v].libelle;

// Moitié des points (2n / 2) plus un : 3 critères, 6 points, seuil 4
export const seuilParDefaut = (nbCriteres: number): number => nbCriteres + 1;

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
  // En cours : NON_VALIDE dès qu'une compétence est non validée ou inatteignable
  decisionPrevue: "VALIDE" | "NON_VALIDE" | "INDETERMINEE";
  // Compétences non validées ou inatteignables
  aRetravailler: number;
};

export type CompetenceACalculer = { id: string; code: string; intitule: string; seuil: number | null; criteres: readonly { id: string }[] };

export function calculerGrille(competences: readonly CompetenceACalculer[], notes: Readonly<Record<string, ValeurNote | null | undefined>>): ResultatGrille {
  const resultats = competences.map((c): ResultatCompetence => {
    const criteresTotal = c.criteres.length;
    let score = 0;
    let criteresNotes = 0;
    for (const critere of c.criteres) {
      const note = notes[critere.id];
      if (!estValeurNote(note)) continue;
      score += note;
      criteresNotes += 1;
    }
    const max = NOTE_MAX * criteresTotal;
    const seuil = c.seuil ?? seuilParDefaut(criteresTotal);
    const restants = criteresTotal - criteresNotes;
    const etat: EtatCompetence =
      restants === 0 ? (score >= seuil ? "validee" : "non_validee") : score + NOTE_MAX * restants < seuil ? "inatteignable" : "en_cours";
    return { id: c.id, code: c.code, score, max, seuil, criteresNotes, criteresTotal, etat };
  });

  const somme = (cle: "score" | "max" | "criteresNotes" | "criteresTotal") => resultats.reduce((total, r) => total + r[cle], 0);
  const criteresTotal = somme("criteresTotal");
  const criteresNotes = somme("criteresNotes");
  const competencesValidees = resultats.filter((r) => r.etat === "validee").length;
  const aRetravailler = resultats.filter((r) => r.etat === "non_validee" || r.etat === "inatteignable").length;
  // Une grille sans critère n'est jamais complète : rien ne se valide à vide
  const complet = criteresTotal > 0 && criteresNotes === criteresTotal;
  const decision = complet ? (competencesValidees === resultats.length ? "VALIDE" : "NON_VALIDE") : null;
  const decisionPrevue = decision ?? (aRetravailler > 0 ? "NON_VALIDE" : "INDETERMINEE");

  return {
    competences: resultats,
    scoreTotal: somme("score"),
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

// « Bloc VALIDÉ », « Bloc NON VALIDÉ : 2 compétences à retravailler » (espace fine avant le deux-points, pas de tiret)
export function libelleDecision(r: Pick<ResultatGrille, "decision" | "aRetravailler">): string {
  if (r.decision === "VALIDE") return "Bloc VALIDÉ";
  if (r.decision === "NON_VALIDE")
    return r.aRetravailler > 0 ? `Bloc NON VALIDÉ${FINE}: ${pluriel(r.aRetravailler, "compétence")} à retravailler` : "Bloc NON VALIDÉ";
  return "Évaluation en cours";
}

// Une compétence inatteignable ne peut plus être validée : elle se dit déjà non validée
export function libelleCompetence(etat: EtatCompetence): "Compétence VALIDÉE" | "Compétence NON VALIDÉE" | "En cours" {
  if (etat === "validee") return "Compétence VALIDÉE";
  if (etat === "non_validee" || etat === "inatteignable") return "Compétence NON VALIDÉE";
  return "En cours";
}
