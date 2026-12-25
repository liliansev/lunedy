import type { APIRoute } from "astro";
import { adresse, articles, jourIso } from "@/lib/blog";

export const GET: APIRoute = async ({ site }) => {
  const liste = await articles();
  const pages = [
    { vers: "/" },
    { vers: "/blog", le: liste[0]?.data.date },
    ...liste.map((a) => ({ vers: adresse(a), le: a.data.maj ?? a.data.date })),
    { vers: "/mentions-legales" },
    { vers: "/confidentialite" },
  ];
  const lignes = pages.map(
    ({ vers, le }: { vers: string; le?: Date }) => `<url><loc>${new URL(vers, site).href}</loc>${le ? `<lastmod>${jourIso(le)}</lastmod>` : ""}</url>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lignes.join("\n")}\n</urlset>\n`,
    {
      headers: { "content-type": "application/xml; charset=utf-8" },
    },
  );
};
