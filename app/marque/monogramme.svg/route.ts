import { connection } from "next/server";
import { marqueCourante } from "@/lib/marque";
import { COULEURS_LUNEDY } from "@/lib/marque-base";
import { multiConstruit } from "@/lib/organisme/construction";

// Monogramme de la marque en SVG (initiale dans le carré d'accent, encre lisible calculée sur l'accent) : icône des
// onglets et de l'appli installable d'une marque sans MARQUE_ICONES_DIR ni logo (lib/marque-base.ts). Jamais le glyphe
// « a » de la marque. Statique pour un organisme unique ;
// à la requête pour plusieurs (marque de l'hôte).
const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET() {
  if (multiConstruit()) await connection();
  const marque = marqueCourante();
  // Sans accent de marque : l'initiale à l'encre dans le carré jaune, comme le logo de la barre latérale.
  const fond = marque.accent?.couleur ?? COULEURS_LUNEDY.jaune;
  const encre = marque.accent?.encre ?? COULEURS_LUNEDY.encre;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${fond}"/><text x="32" y="44" text-anchor="middle" font-family="Gabarito, -apple-system, Segoe UI, Helvetica, Arial, sans-serif" font-size="36" font-weight="700" fill="${encre}">${echapper(marque.initiale)}</text></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
