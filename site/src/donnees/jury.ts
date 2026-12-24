import type { Note } from "@/lib/jury";

// La grille à finir par le visiteur : quatre critères déjà notés, deux à lui.
export type Critere = { texte: string; note: Note | null };

export const GRILLE: readonly { competence: string; criteres: readonly Critere[] }[] = [
  {
    competence: "Cadrer le besoin",
    criteres: [
      { texte: "Le besoin est écrit avec les mots des utilisateurs", note: 2 },
      { texte: "Les priorités sont classées et expliquées", note: 1 },
      { texte: "Les risques sont repérés avant le lancement", note: null },
    ],
  },
  {
    competence: "Conduire le projet",
    criteres: [
      { texte: "Le planning tient compte des absences", note: 2 },
      { texte: "Les écarts sont signalés à temps", note: 0 },
      { texte: "Le bilan est partagé avec l'équipe", note: null },
    ],
  },
];
