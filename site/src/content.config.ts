import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { RUBRIQUES } from "@/donnees/rubriques";

// Mode d'emploi du blog : docs/BLOG.md. Un titre ou une description trop longs arrêtent la construction.
const blog = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/blog" }),
  schema: z.object({
    titre: z.string().max(90),
    /** Titre pour les moteurs, quand celui de la page dépasse 60 caractères */
    titreMoteurs: z.string().max(65).optional(),
    description: z.string().max(160),
    /** La réponse courte à la question du lecteur, en deux ou trois phrases */
    enBref: z.string().max(420),
    rubrique: z.enum(RUBRIQUES),
    date: z.coerce.date(),
    maj: z.coerce.date().optional(),
    brouillon: z.boolean().default(false),
  }),
});

export const collections = { blog };
