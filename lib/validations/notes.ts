import { z } from "zod";

const id = z.string().min(1).max(40);

// Une note a un texte, un moment de la vidéo, ou les deux (un marque-page n'a que le moment).
export const ajouterNoteSchema = z
  .object({
    leconId: id,
    texte: z.string().trim().max(1000, "1 000 caractères au plus."),
    secondes: z.number().int().min(0).max(86_400).nullable(),
  })
  .refine((v) => v.texte !== "" || v.secondes !== null, { message: "Écrivez votre note, ou posez un marque-page.", path: ["texte"] });
export type AjouterNoteInput = z.infer<typeof ajouterNoteSchema>;

export const supprimerNoteSchema = z.object({ id });
