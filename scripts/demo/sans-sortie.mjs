// Chargé avant l'application de la démo (NODE_OPTIONS=--import) : aucune requête ne quitte la machine. Une adresse publique
// de la démo (fichiers, application) est ramenée sur la machine ; tout autre hôte est refusé.
import http from "node:http";
import https from "node:https";

const PUBLIQUE = new URL(process.env.DEMO_URL);
const APPLICATION = process.env.DEMO_APPLICATION;
const STOCKAGE = process.env.DEMO_STOCKAGE;
const LOCAUX = new Set(["127.0.0.1", "localhost", "[::1]"]);
const refus = (hote) => new Error(`La démo n’appelle aucun service extérieur (${hote}).`);

const fetchOrigine = globalThis.fetch;
globalThis.fetch = async function fetchSansSortie(entree, init) {
  const requete = entree instanceof Request ? entree : null;
  const url = new URL(requete ? requete.url : String(entree));
  if (url.origin === PUBLIQUE.origin) {
    const fichier = url.pathname.startsWith("/demo/stockage/");
    const cible = fichier ? STOCKAGE + url.pathname.slice("/demo/stockage".length) : APPLICATION + url.pathname;
    if (!requete) return fetchOrigine(cible + url.search, init);
    const corps = ["GET", "HEAD"].includes(requete.method) ? undefined : await requete.arrayBuffer();
    return fetchOrigine(cible + url.search, { method: requete.method, headers: requete.headers, body: corps, signal: requete.signal, ...init });
  }
  if (url.protocol === "data:" || url.protocol === "blob:" || LOCAUX.has(url.hostname)) return fetchOrigine(entree, init);
  throw refus(url.hostname);
};

// Même règle pour les appels faits sans fetch (« appeler une URL » d'une automatisation)
const hoteDe = (args) => {
  const [a, b] = args;
  if (typeof a === "string" || a instanceof URL) return new URL(a).hostname;
  return (a ?? b)?.hostname ?? (a ?? b)?.host ?? "localhost";
};
for (const client of [http, https])
  for (const nom of ["request", "get"]) {
    const origine = client[nom];
    client[nom] = function requeteSansSortie(...args) {
      const hote = String(hoteDe(args)).replace(/:\d+$/, "");
      if (!LOCAUX.has(hote) && hote !== "::1") throw refus(hote);
      return origine.apply(this, args);
    };
  }
