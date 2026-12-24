import { defineMiddleware } from "astro:middleware";
import { typo } from "@/lib/typo";

// Passe la typographie française sur les textes de chaque page construite, jamais sur les balises, le code, les styles
// ni les scripts.
const SANS_TYPO = /(<(script|style|pre|code)\b[\s\S]*?<\/\2>|<!--[\s\S]*?-->|<[^>]+>)/gi;
const DECODE: Record<string, string> = { "&#39;": "'", "&#x27;": "'", "&#8217;": "’" };

export const onRequest = defineMiddleware(async (_, suite) => {
  const reponse = await suite();
  if (!reponse.headers.get("content-type")?.includes("text/html")) return reponse;
  const html = await reponse.text();
  let sortie = "";
  let debut = 0;
  for (const balise of html.matchAll(SANS_TYPO)) {
    sortie += typo(html.slice(debut, balise.index).replace(/&#39;|&#x27;|&#8217;/g, (e) => DECODE[e] ?? e)) + balise[0];
    debut = balise.index + balise[0].length;
  }
  return new Response(sortie + typo(html.slice(debut)), { status: reponse.status, headers: reponse.headers });
});
