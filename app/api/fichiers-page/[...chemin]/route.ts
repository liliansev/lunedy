import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

// Fichiers de page (/_next/static) des autres versions de l'application. Chaque version ne sert que les siens ; pendant une
// mise en ligne, l'ancienne et la nouvelle répondent ensemble quelques secondes, et une page ouverte avant la mise en ligne
// demande encore les siens longtemps après. Chaque version dépose donc ses fichiers dans un dossier commun au démarrage
// (deploy/image/demarrer.sh) et next.config.ts renvoie ici ce que Next n'a pas trouvé. Sans dossier commun
// (FICHIERS_PAGE_COMMUNS vide : développement, démo, Docker Compose), l'introuvable reste introuvable.
const TYPES: Record<string, string> = {
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const introuvable = () => new Response("Not Found", { status: 404, headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" } });

export async function GET(_requete: Request, { params }: RouteContext<"/api/fichiers-page/[...chemin]">) {
  const { chemin } = await params;
  const dossier = process.env.FICHIERS_PAGE_COMMUNS;
  const type = TYPES[extname(chemin.at(-1) ?? "")];
  // Des noms simples seulement : ni « .. », ni barre, ni fichier caché
  if (!dossier || !type || !chemin.every((morceau) => /^[\w~-][\w.~-]*$/.test(morceau))) return introuvable();
  try {
    const contenu = await readFile(join(/* turbopackIgnore: true */ dossier, ...chemin));
    // Le nom porte l'empreinte du contenu, comme pour les fichiers que Next sert lui-même
    return new Response(new Uint8Array(contenu), { headers: { "cache-control": "public, max-age=31536000, immutable", "content-type": type } });
  } catch {
    return introuvable();
  }
}
