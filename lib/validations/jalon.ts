import { z } from "zod";

export const MAX_COMPETENCES = 12;

// Contenu de Lecon.donnees pour une leçon de type JALON : les compétences acquises à ce point du parcours. Un jalon
// sans compétences a `donnees` vide.
export const donneesJalonSchema = z.object({
  competences: z
    .array(z.string().trim().min(1, "Une compétence est vide.").max(160, "160 caractères au plus par compétence."))
    .max(MAX_COMPETENCES, `${MAX_COMPETENCES} compétences au plus.`),
});
export type DonneesJalon = z.infer<typeof donneesJalonSchema>;

// Lecture tolérante côté élève : des données absentes ou invalides donnent une liste vide.
export function competencesDe(donnees: unknown): string[] {
  const lu = donneesJalonSchema.safeParse(donnees);
  return lu.success ? lu.data.competences : [];
}

// Constructeur : la liste complète, dans l'ordre.
export const enregistrerCompetencesSchema = z.object({ id: z.string().min(1).max(40), competences: donneesJalonSchema.shape.competences });
