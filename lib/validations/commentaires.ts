import { z } from "zod";
import { MAX_COMMENTAIRE, motifMentions } from "@/lib/lecon-bornes";

export { MAX_COMMENTAIRE, motifMentions };

const id = z.string().min(1).max(40);

export const publierCommentaireSchema = z.object({
  leconId: id,
  texte: z
    .string()
    .trim()
    .min(1, "Écrivez votre message avant de publier.")
    .max(MAX_COMMENTAIRE, "4 000 caractères au plus.")
    // Pas plus d'une ligne vide d'affilée : un message ne s'étire pas sur des écrans entiers.
    .transform((t) => t.replace(/\n{3,}/g, "\n\n")),
  // Réponse : le commentaire de premier niveau auquel on répond
  parentId: id.nullable(),
  // Question liée à un moment de la vidéo
  secondes: z.number().int().min(0).max(86_400).nullable(),
});
export type PublierCommentaireInput = z.infer<typeof publierCommentaireSchema>;

export const supprimerCommentaireSchema = z.object({ id });

// Personnes réellement mentionnées dans un texte, dans l'ordre d'apparition, sans doublon.
export function mentionsDans<T extends { nom: string }>(texte: string, personnes: T[]): T[] {
  const motif = motifMentions(personnes.map((p) => p.nom));
  if (!motif) return [];
  const trouvees: T[] = [];
  for (const m of texte.matchAll(new RegExp(motif, "gu"))) {
    const nom = m[0].slice(1);
    for (const p of personnes) if (p.nom === nom && !trouvees.includes(p)) trouvees.push(p);
  }
  return trouvees;
}
