import { z } from "zod";
import { NOTE_MAX } from "@/lib/validations/automatisations";

// Notes internes de la fiche élève (lib/notes-fiche.ts) : écrites à la main par l'équipe, ou par une automatisation.

export const ajouterNoteSchema = z.object({
  userId: z.string().min(1).max(40),
  texte: z.string().trim().min(1, "Écrivez la note.").max(NOTE_MAX, `${NOTE_MAX} caractères au plus.`),
});
export type AjouterNoteInput = z.input<typeof ajouterNoteSchema>;

export const noteIdSchema = z.object({ id: z.string().min(1).max(40) });

// « Annuler » après une suppression : la note revient telle qu'elle était (auteur, automatisation, date)
export const retablirNoteSchema = z.object({
  id: z.string().min(1).max(40),
  userId: z.string().min(1).max(40),
  texte: z.string().min(1).max(NOTE_MAX),
  auteurId: z.string().max(40).nullable(),
  automatisationId: z.string().max(40).nullable(),
  etapeId: z.string().max(40).nullable(),
  origine: z.string().max(400).nullable(),
  cle: z.string().max(200).nullable(),
  createdAt: z.iso.datetime(),
});
export type NoteSupprimee = z.output<typeof retablirNoteSchema>;
