import type { APIRoute } from "astro";
import { adresse, articles, BLOG_DESCRIPTION, BLOG_TITRE, xml } from "@/lib/blog";
import { typo } from "@/lib/typo";

export const GET: APIRoute = async ({ site }) => {
  const complete = (vers: string) => new URL(vers, site).href;
  const entrees = (await articles()).map(
    (a) =>
      `<item><title>${xml(typo(a.data.titre))}</title><link>${complete(adresse(a))}</link><guid>${complete(adresse(a))}</guid>` +
      `<pubDate>${a.data.date.toUTCString()}</pubDate><description>${xml(typo(a.data.description))}</description></item>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
      `<title>${xml(BLOG_TITRE)}</title><link>${complete("/blog")}</link><description>${xml(typo(BLOG_DESCRIPTION))}</description><language>fr</language>` +
      `<atom:link href="${complete("/blog/flux.xml")}" rel="self" type="application/rss+xml"/>\n${entrees.join("\n")}\n</channel></rss>\n`,
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
};
