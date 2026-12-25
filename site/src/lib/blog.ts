import { getCollection, type CollectionEntry } from "astro:content";

export type Article = CollectionEntry<"blog">;

export const BLOG_TITRE = "Le blog de Lunedy";
export const BLOG_DESCRIPTION =
  "Un article par semaine pour les organismes de formation : Qualiopi, émargement, jurys, cours en ligne et gestion, textes officiels à l'appui.";

/** Les articles publiés, du plus récent au plus ancien */
export async function articles(): Promise<Article[]> {
  const tous = await getCollection("blog", ({ data }) => !data.brouillon);
  return tous.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const adresse = (article: Article) => `/blog/${article.id}`;

const FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const dateLisible = (date: Date) => FORMAT.format(date).replace(/^1 /, "1er ");
export const jourIso = (date: Date) => date.toISOString().slice(0, 10);

const MOTS_PAR_MINUTE = 220;
export const minutes = (article: Article) => Math.max(1, Math.round((article.body ?? "").split(/\s+/).length / MOTS_PAR_MINUTE));

export const xml = (texte: string) => texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
