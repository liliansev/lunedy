// Mini HTTP Request du bac à sable : l'appel part directement du navigateur de l'élève, sans passer par le serveur.
// Jamais de cookie envoyé (credentials: "omit"), adresse complète obligatoire.

export const DELAI_HTTP = 15_000;
// Au-delà, la réponse s'affiche tronquée (« Copier » garde tout).
export const AFFICHAGE_MAX = 100_000;

export type Parametre = { id: number; nom: string; valeur: string };

export type Adresse = { ok: true; href: string } | { ok: false; message: string };

export type ReponseHttp =
  | { ok: true; statut: number; texteStatut: string; duree: number; taille: number; texte: string; json?: unknown }
  | { ok: false; message: string; detail?: string };

// Adresse appelée : l'URL saisie, plus les paramètres de requête non vides (ajoutés à ceux déjà présents dans l'URL).
export function construireAdresse(url: string, parametres: Parametre[]): Adresse {
  const brute = url.trim();
  if (!brute) return { ok: false, message: "Écrivez l’adresse de l’API, par exemple https://pokeapi.co/api/v2/pokemon." };
  let adresse: URL;
  try {
    adresse = new URL(brute);
  } catch {
    return { ok: false, message: "Adresse invalide : elle doit être complète et commencer par https://." };
  }
  if (adresse.protocol !== "https:" && adresse.protocol !== "http:") return { ok: false, message: "L’adresse doit commencer par https://." };
  for (const p of parametres) if (p.nom.trim()) adresse.searchParams.append(p.nom.trim(), p.valeur);
  return { ok: true, href: adresse.href };
}

export async function envoyerRequete({
  methode,
  href,
  corps,
  signal,
}: {
  methode: "GET" | "POST";
  href: string;
  corps?: string;
  signal: AbortSignal;
}): Promise<ReponseHttp> {
  // Une page en https ne peut pas appeler une adresse en http : le navigateur bloque sans rien dire.
  if (window.location.protocol === "https:" && href.startsWith("http:")) {
    return { ok: false, message: "Le navigateur bloque les adresses en http:// depuis cette page. Essayez la même adresse en https://." };
  }
  const delai = new AbortController();
  const minuterie = setTimeout(() => delai.abort(), DELAI_HTTP);
  const arreter = () => delai.abort();
  signal.addEventListener("abort", arreter);
  const debut = performance.now();
  try {
    const reponse = await fetch(href, {
      method: methode,
      headers: methode === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: methode === "POST" ? corps : undefined,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: delai.signal,
    });
    const texte = await reponse.text();
    const duree = performance.now() - debut;
    let json: unknown;
    const typeContenu = reponse.headers.get("content-type") ?? "";
    if (typeContenu.includes("json") || /^\s*[[{]/.test(texte)) {
      try {
        json = JSON.parse(texte);
      } catch {
        json = undefined;
      }
    }
    return {
      ok: true,
      statut: reponse.status,
      texteStatut: reponse.statusText,
      duree,
      taille: new TextEncoder().encode(texte).length,
      texte,
      json,
    };
  } catch (e) {
    if (delai.signal.aborted && !signal.aborted) {
      return { ok: false, message: `L’API n’a pas répondu en ${DELAI_HTTP / 1000} secondes. Réessayez plus tard, ou testez-la dans n8n.` };
    }
    // fetch ne dit pas pourquoi : réseau coupé, adresse inconnue ou refus CORS se ressemblent tous.
    return {
      ok: false,
      message:
        "La requête n’a pas abouti. Soit l’adresse est injoignable, soit cette API refuse les appels depuis un navigateur (CORS) : testez-la dans n8n, qui n’a pas cette limite.",
      detail: e instanceof Error ? e.message : undefined,
    };
  } finally {
    clearTimeout(minuterie);
    signal.removeEventListener("abort", arreter);
  }
}
