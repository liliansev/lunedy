import { z } from "zod";

export { indexChapitre } from "@/lib/lecon-bornes";

export const MAX_CHAPITRES = 40;

const chapitre = z.object({
  // Début du chapitre en secondes depuis le début de la vidéo
  debut: z
    .number()
    .int()
    .min(0)
    .max(24 * 3600),
  titre: z.string().trim().min(1, "Un chapitre n’a pas de titre.").max(120, "120 caractères au plus par chapitre."),
});

// Contenu de Lecon.donnees pour une leçon de type VIDEO : ses chapitres, dans l'ordre, le premier à 0.
// Une leçon vidéo sans chapitres a `donnees` vide ; le lecteur et l'onglet Chapitres s'en passent.
export const donneesVideoSchema = z.object({
  chapitres: z
    .array(chapitre)
    .max(MAX_CHAPITRES, `${MAX_CHAPITRES} chapitres au plus.`)
    .refine((liste) => liste.every((c, i) => i === 0 || c.debut > liste[i - 1]!.debut), "Les chapitres doivent se suivre dans le temps.")
    .refine((liste) => liste.length === 0 || liste[0]!.debut === 0, "Le premier chapitre commence à 0:00."),
});
export type DonneesVideo = z.infer<typeof donneesVideoSchema>;
export type Chapitre = DonneesVideo["chapitres"][number];

// Lecture tolérante côté élève : des données absentes ou invalides donnent une liste vide.
export function chapitresDe(donnees: unknown): Chapitre[] {
  const lu = donneesVideoSchema.safeParse(donnees);
  return lu.success ? lu.data.chapitres : [];
}

// Constructeur : la liste complète, dans l'ordre.
export const enregistrerChapitresSchema = z.object({ id: z.string().min(1).max(40), chapitres: donneesVideoSchema.shape.chapitres });

// Constructeur : relire les chapitres d'une leçon.
export const lireChapitresSchema = z.object({ id: z.string().min(1).max(40) });

// « 4:12 », « 04:12 », « 1:02:03 » ou « 75 » (secondes) en secondes ; null si illisible.
export function lireTimecode(texte: string): number | null {
  const brut = texte.trim();
  if (/^\d{1,5}$/.test(brut)) return Number(brut);
  const morceaux = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/.exec(brut);
  if (!morceaux) return null;
  const [, h, m, s] = morceaux;
  if (Number(s) > 59 || (h !== undefined && Number(m) > 59)) return null;
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s);
}

// Liste collée depuis une description (« 0:00 Introduction », une ligne par chapitre, tiret ou point facultatifs
// après le temps). Renvoie null si moins de deux lignes se lisent : c'est alors un collage ordinaire.
export function lireListeChapitres(texte: string): Chapitre[] | null {
  const lignes = texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lus: Chapitre[] = [];
  for (const ligne of lignes) {
    const m = /^[([]?((?:\d{1,2}:)?\d{1,3}:\d{2})[)\]]?\s*[-\u2013\u2014:.|]?\s+(.+)$/.exec(ligne);
    const debut = m ? lireTimecode(m[1]!) : null;
    if (m && debut !== null) lus.push({ debut, titre: m[2]!.trim().slice(0, 120) });
  }
  if (lus.length < 2) return null;
  return lus.sort((a, b) => a.debut - b.debut).filter((c, i, liste) => i === 0 || c.debut !== liste[i - 1]!.debut);
}
