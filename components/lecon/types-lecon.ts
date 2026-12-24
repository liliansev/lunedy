import { Document, Drapeau, type Icone, Lecture, Liste, Outil, Question } from "@/components/icones";
import type { TypeLecon } from "@/generated/prisma/enums";

// Icône (pleine, components/icones.tsx) et libellé de chaque type de leçon, partagés par l'espace élève et le constructeur.
export const ICONE_TYPE: Record<TypeLecon, Icone> = {
  VIDEO: Lecture,
  TEXTE: Document,
  QUIZ: Question,
  ATELIER: Outil,
  CHECKLIST: Liste,
  JALON: Drapeau,
};

export const LIBELLE_TYPE: Record<TypeLecon, string> = {
  VIDEO: "Vidéo",
  TEXTE: "Texte",
  QUIZ: "Quiz",
  ATELIER: "Atelier",
  CHECKLIST: "Check-list",
  JALON: "Jalon",
};
