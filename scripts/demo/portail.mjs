// Porte d'entrée de la démo : la page /demo (code d'accès, un bouton par rôle), les e-mails et fichiers fictifs, puis tout
// le reste, transmis tel quel à l'application. Rien n'est ajouté à l'application elle-même.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, request as requeteHttp } from "node:http";

const COOKIE = "lunedy_demo";
const FENETRE = 10 * 60_000;
const ESSAIS_PAR_IP = 10;
const ESSAIS_EN_TOUT = 100;
const PAUSE_REMISE = 5 * 60_000;

const ROLES = [
  { cle: "admin", nom: "Administration", texte: "Inscriptions, sessions, conventions, Qualiopi, réglages." },
  { cle: "formateur", nom: "Formateur", texte: "Ses séances, ses salles, l’émargement de ses groupes." },
  { cle: "jury", nom: "Membre du jury", texte: "Les passages du jour, la grille, la délibération." },
  { cle: "stagiaire", nom: "Stagiaire", texte: "Ses formations, son parcours, sa convention, ses signatures." },
];

const html = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const STYLE = `
  :root { color-scheme: light dark; --fond: #fafafa; --carte: #fff; --encre: #18181b; --encre2: #5b5b64; --filet: #e2e2e6; }
  @media (prefers-color-scheme: dark) { :root { --fond: #131316; --carte: #1c1c20; --encre: #f4f4f5; --encre2: #b4b4bb; --filet: #3a3a42; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 48px 16px 64px; }
  h1 { margin: 0 0 4px; font-size: 26px; line-height: 1.2; }
  p { margin: 0; color: var(--encre2); }
  a { color: inherit; }
  .roles { display: grid; gap: 12px; margin: 28px 0; padding: 0; list-style: none; }
  .roles button { display: block; width: 100%; padding: 16px; border: 1px solid var(--filet); border-radius: 12px; background: var(--carte); color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .roles button:hover, .roles button:focus-visible { border-color: var(--encre); }
  .roles strong { display: block; }
  .roles span { color: var(--encre2); font-size: 14px; }
  .code { display: grid; gap: 12px; margin-top: 28px; }
  input { width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid var(--filet); border-radius: 10px; background: var(--carte); color: inherit; font: inherit; }
  .plein { min-height: 44px; padding: 0 20px; border: 0; border-radius: 22px; background: var(--encre); color: var(--fond); font: inherit; font-weight: 600; cursor: pointer; }
  .pied { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--filet); font-size: 14px; }
  .pied a, .pied button { display: inline-flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
  .erreur { color: #b42318; }
  @media (prefers-color-scheme: dark) { .erreur { color: #ff9c92; } }
`;
const page = (titre, corps, entete = "") =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">${entete}<title>${html(titre)}</title><style>${STYLE}</style></head><body><main>${corps}</main></body></html>`;

// Page demandée avant l'entrée (lien ou QR code ouvert sur un autre appareil) : un chemin du site, rien d'autre
function suiteSure(valeur) {
  if (typeof valeur !== "string" || !/^\/(?![/\\])[^\s\\]*$/.test(valeur) || valeur.length > 500) return "";
  return valeur === "/demo" || valeur.startsWith("/demo/") ? "" : valeur;
}
const champSuite = (suite) => (suite ? `<input type="hidden" name="suite" value="${html(suite)}">` : "");

/**
 * @param {{ url: string, code: string, application: number, services: number, entrer: (role: string) => Promise<string>,
 *   remettre: () => void, etat: { pret: boolean, premier: boolean, remiseLe: number } }} o
 */
export function creerPortail({ url, code, application, services, entrer, remettre, etat }) {
  const publique = new URL(url);
  const securise = publique.protocol === "https:";
  const sceau = code ? createHmac("sha256", code).update("entrée de la démo").digest("hex") : "";
  const egal = (a, b) => {
    const cle = randomBytes(32);
    const h = (t) => createHmac("sha256", cle).update(String(t)).digest();
    return timingSafeEqual(h(a), h(b));
  };
  const essais = new Map();
  let essaisEnTout = { n: 0, depuis: 0 };
  // La dernière adresse est celle que pose le proxy de confiance ; les précédentes viennent du visiteur
  const ipDe = (requete) =>
    String(requete.headers["x-forwarded-for"] ?? "")
      .split(",")
      .at(-1)
      .trim() ||
    requete.socket.remoteAddress ||
    "?";
  const tropDEssais = (ip) => {
    const maintenant = Date.now();
    for (const [cle, e] of essais) if (maintenant - e.depuis > FENETRE) essais.delete(cle);
    if (maintenant - essaisEnTout.depuis > FENETRE) essaisEnTout = { n: 0, depuis: maintenant };
    return (essais.get(ip)?.n ?? 0) >= ESSAIS_PAR_IP || essaisEnTout.n >= ESSAIS_EN_TOUT;
  };
  const compterEssai = (ip) => {
    const e = essais.get(ip) ?? { n: 0, depuis: Date.now() };
    e.n++;
    essais.set(ip, e);
    essaisEnTout.n++;
  };
  const cookies = (requete) =>
    Object.fromEntries(
      String(requete.headers.cookie ?? "")
        .split(";")
        .map((c) => c.trim().split("="))
        .filter((c) => c[0]),
    );
  const entre = (requete) => !sceau || egal(cookies(requete)[COOKIE] ?? "", sceau);

  const repondre = (reponse, statut, corps, entetes = {}) => {
    reponse.writeHead(statut, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      ...entetes,
    });
    reponse.end(corps);
  };
  const rediriger = (reponse, vers, poses) => repondre(reponse, 303, "", { location: vers, ...(poses ? { "set-cookie": poses } : {}) });
  const poser = (nom, valeur, duree) => `${nom}=${valeur}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${duree}${securise ? "; Secure" : ""}`;

  const lireFormulaire = async (requete) => {
    let corps = "";
    for await (const morceau of requete) {
      corps += morceau;
      if (corps.length > 10_000) throw new Error("formulaire trop long");
    }
    return new URLSearchParams(corps);
  };
  // Un formulaire ne vient que de la démo elle-même
  const memeOrigine = (requete) => requete.headers.origin === publique.origin || requete.headers["sec-fetch-site"] === "same-origin";

  const pageCode = (suite, erreur = "") =>
    page(
      "Démo de Lunedy",
      `<h1>Démo de Lunedy</h1><p>Entrez le code reçu pour la visiter.</p><form class="code" method="post" action="/demo/code">${champSuite(suite)}<label for="code">Code d’accès</label><input id="code" name="code" type="password" autocomplete="current-password" required autofocus>${erreur ? `<p class="erreur" role="alert">${html(erreur)}</p>` : ""}<div><button class="plein">Entrer</button></div></form>`,
    );
  const pageRoles = (suite, avis = "") =>
    page(
      "Démo de Lunedy",
      `<h1>Démo de Lunedy</h1><p>Un organisme fictif. Choisissez qui vous êtes.</p>${avis ? `<p role="status">${html(avis)}</p>` : ""}<ul class="roles">${ROLES.map(
        (r) =>
          `<li><form method="post" action="/demo/entrer/${r.cle}">${champSuite(suite)}<button><strong>${html(r.nom)}</strong><span>${html(r.texte)}</span></button></form></li>`,
      ).join(
        "",
      )}</ul><p>Pour changer de rôle, revenez à cette page. Essayez tout : les données reviennent à neuf chaque nuit.</p><div class="pied"><a href="/demo/courriels">E-mails envoyés par la démo</a><a href="/connexion?voir">Page de connexion</a><form method="post" action="/demo/remettre"><button>Remettre à neuf maintenant</button></form></div>`,
    );
  const pageAttente = () =>
    page(
      "La démo se prépare",
      `<h1>La démo se prépare</h1><p>Ses données reviennent à neuf. Cette page s’ouvrira seule d’ici une à deux minutes.</p>`,
      `<meta http-equiv="refresh" content="4">`,
    );

  // Transmet la requête à un service de la machine
  const transmettre = (requete, reponse, port, chemin, { entetes = {}, reecrire } = {}) => {
    const amont = requeteHttp(
      {
        host: "127.0.0.1",
        port,
        method: requete.method,
        path: chemin,
        headers: {
          ...requete.headers,
          host: publique.host,
          "x-forwarded-host": publique.host,
          "x-forwarded-proto": publique.protocol.slice(0, -1),
          "x-forwarded-for": ipDe(requete),
          ...entetes,
        },
      },
      (retour) => {
        const tetes = { ...retour.headers, "x-robots-tag": "noindex, nofollow" };
        if (!reecrire) {
          reponse.writeHead(retour.statusCode ?? 502, tetes);
          retour.pipe(reponse);
          return;
        }
        const morceaux = [];
        retour.on("data", (m) => morceaux.push(m));
        retour.on("end", () => {
          delete tetes["content-length"];
          reponse.writeHead(retour.statusCode ?? 502, tetes);
          reponse.end(reecrire(Buffer.concat(morceaux).toString("utf8")));
        });
      },
    );
    amont.on("error", () => {
      if (reponse.headersSent) return reponse.destroy();
      repondre(reponse, 503, pageAttente(), { "retry-after": "5" });
    });
    reponse.on("close", () => amont.destroy());
    requete.pipe(amont);
  };

  async function demo(requete, reponse, adresse) {
    const { pathname: chemin, searchParams } = adresse;
    if (requete.method === "POST") {
      if (!memeOrigine(requete)) return repondre(reponse, 403, page("Refusé", "<h1>Demande refusée</h1>"));
      const formulaire = await lireFormulaire(requete);
      const suite = suiteSure(formulaire.get("suite"));
      if (chemin === "/demo/code") {
        const ip = ipDe(requete);
        if (tropDEssais(ip)) return repondre(reponse, 429, pageCode(suite, "Trop d’essais. Réessayez dans dix minutes."));
        if (!egal(formulaire.get("code")?.trim() ?? "", code)) {
          compterEssai(ip);
          return repondre(reponse, 401, pageCode(suite, "Ce code n’est pas le bon."));
        }
        return rediriger(reponse, suite ? `/demo?suite=${encodeURIComponent(suite)}` : "/demo", poser(COOKIE, sceau, 30 * 86_400));
      }
      if (!entre(requete)) return rediriger(reponse, "/demo");
      const role = /^\/demo\/entrer\/([a-z]+)$/.exec(chemin)?.[1];
      if (role && ROLES.some((r) => r.cle === role)) {
        const jeton = await entrer(role);
        const vers = `/api/auth/magic-link/verify?token=${jeton}&callbackURL=${encodeURIComponent(suite || "/connexion/arrivee")}`;
        // « Voir en tant que » ouvert par le rôle précédent : fermé
        return rediriger(reponse, vers, [poser("lms_apercu", "", 0), poser("lms_apercu_retour", "", 0)]);
      }
      if (chemin === "/demo/remettre") {
        if (Date.now() - etat.remiseLe < PAUSE_REMISE) return rediriger(reponse, "/demo?avis=recent");
        remettre();
        return rediriger(reponse, "/demo");
      }
      return repondre(reponse, 404, page("Introuvable", `<h1>Page introuvable</h1><p><a href="/demo">Revenir à la démo</a></p>`));
    }
    const suite = suiteSure(searchParams.get("suite"));
    if (!entre(requete)) return chemin === "/demo" ? repondre(reponse, 200, pageCode(suite)) : rediriger(reponse, "/demo");
    if (chemin.startsWith("/demo/stockage/") && ["GET", "HEAD"].includes(requete.method ?? ""))
      return transmettre(requete, reponse, services, chemin.slice("/demo/stockage".length) + adresse.search);
    if (chemin === "/demo/courriels" || chemin.startsWith("/demo/courriels/"))
      return transmettre(requete, reponse, services, chemin.slice("/demo".length), {
        entetes: { "accept-encoding": "identity" },
        reecrire: chemin.endsWith("/corps")
          ? undefined
          : (t) => t.replaceAll(/(href|src)="\/courriels/g, '$1="/demo/courriels').replaceAll('href="/">Revenir', 'href="/demo">Revenir'),
      });
    if (chemin === "/demo/visio") {
      const salle = (searchParams.get("salle") ?? "").slice(0, 80);
      return repondre(
        reponse,
        200,
        page(
          "Salle de réunion",
          `<h1>${html(salle || "Salle de réunion")}</h1><p>Ici s’ouvrirait votre outil de visio (Meet, Zoom, Teams). La démo n’en lance aucun : fermez cet onglet pour revenir.</p>`,
        ),
      );
    }
    if (chemin === "/demo")
      return repondre(
        reponse,
        200,
        pageRoles(suite, searchParams.get("avis") === "recent" ? "La démo vient d’être remise à neuf : patientez cinq minutes." : ""),
      );
    return repondre(reponse, 404, page("Introuvable", `<h1>Page introuvable</h1><p><a href="/demo">Revenir à la démo</a></p>`));
  }

  const serveur = createServer(async (requete, reponse) => {
    try {
      const adresse = new URL(requete.url ?? "/", publique);
      const chemin = adresse.pathname;
      // Santé : une remise à neuf n'est pas une panne, le conteneur ne doit pas être relancé
      if (chemin === "/api/sante" && !etat.pret)
        return repondre(reponse, etat.premier ? 503 : 200, JSON.stringify({ ok: !etat.premier }), { "content-type": "application/json" });
      if (chemin === "/robots.txt") return repondre(reponse, 200, "User-agent: *\nDisallow: /\n", { "content-type": "text/plain" });
      if (!etat.pret) return repondre(reponse, 503, pageAttente(), { "retry-after": "5" });
      if (chemin === "/api/sante") return transmettre(requete, reponse, application, requete.url);
      if (chemin === "/demo" || chemin.startsWith("/demo/")) return await demo(requete, reponse, adresse);
      if (!entre(requete)) {
        if (requete.method !== "GET" || chemin.startsWith("/api/") || chemin.startsWith("/_next/"))
          return repondre(reponse, 401, JSON.stringify({ erreur: "Entrez par /demo." }), { "content-type": "application/json" });
        const suite = suiteSure(chemin + adresse.search);
        return rediriger(reponse, suite && suite !== "/" ? `/demo?suite=${encodeURIComponent(suite)}` : "/demo");
      }
      // La page de connexion de l'application mène aux quatre rôles, sauf demande de la voir
      if (chemin === "/connexion" && requete.method === "GET" && !adresse.searchParams.has("voir")) {
        const suite = suiteSure(adresse.searchParams.get("suite"));
        return rediriger(reponse, suite && suite !== "/" ? `/demo?suite=${encodeURIComponent(suite)}` : "/demo");
      }
      return transmettre(requete, reponse, application, requete.url);
    } catch (e) {
      console.error("[démo]", e);
      if (!reponse.headersSent) repondre(reponse, 500, page("Erreur", `<h1>La démo a rencontré une erreur</h1><p><a href="/demo">Revenir à la démo</a></p>`));
      else reponse.destroy();
    }
  });
  return serveur;
}
