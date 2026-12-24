// Règle de décision du jury avec le barème de départ de l'application (lib/qualiopi/jury/calcul.ts, qui fait foi) :
// notes de 0 à 2, toutes les compétences validées.

export type Note = 0 | 1 | 2;
export const NOTE_MAX = 2;
export const LIBELLES_NOTES = ["Non acquis", "Partiellement acquis", "Acquis"] as const;

// Moitié des points plus un, avec des notes sur 2 : 3 critères, 6 points, seuil 4
export const seuilParDefaut = (nbCriteres: number): number => nbCriteres + 1;

export type Bilan = { score: number; max: number; seuil: number; etat: "validee" | "non-validee" | "en-cours" };

export function bilanCompetence(notes: readonly (Note | null)[]): Bilan {
  const notees = notes.filter((n): n is Note => n !== null);
  const score = notees.reduce<number>((total, n) => total + n, 0);
  const seuil = seuilParDefaut(notes.length);
  const restants = notes.length - notees.length;
  const etat = restants === 0 ? (score >= seuil ? "validee" : "non-validee") : score + NOTE_MAX * restants < seuil ? "non-validee" : "en-cours";
  return { score, max: NOTE_MAX * notes.length, seuil, etat };
}

export function decisionBloc(competences: readonly (readonly (Note | null)[])[]): { texte: string; etat: Bilan["etat"] } {
  const bilans = competences.map(bilanCompetence);
  if (competences.flat().some((n) => n === null)) return { texte: "Évaluation en cours", etat: "en-cours" };
  const ratees = bilans.filter((b) => b.etat !== "validee").length;
  if (ratees === 0) return { texte: "Bloc VALIDÉ", etat: "validee" };
  return { texte: `Bloc NON VALIDÉ : ${ratees} compétence${ratees > 1 ? "s" : ""} à retravailler`, etat: "non-validee" };
}
