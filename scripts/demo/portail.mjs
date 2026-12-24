// Porte d'entrée de la démo : la page /demo (code d'accès, un bouton par rôle), les e-mails et fichiers fictifs, puis tout
// le reste, transmis tel quel à l'application. Rien n'est ajouté à l'application elle-même.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, request as requeteHttp } from "node:http";

const COOKIE = "lunedy_demo";
const FENETRE = 10 * 60_000;
const ESSAIS_PAR_IP = 10;
const ESSAIS_EN_TOUT = 100;
const PAUSE_REMISE = 5 * 60_000;

// Tracés Lucide, 24 px
const ROLES = [
  {
    cle: "admin",
    nom: "Administration",
    texte: "Inscriptions, sessions, conventions, Qualiopi, réglages.",
    teinte: "#ffd766",
    trace: "M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8",
  },
  {
    cle: "formateur",
    nom: "Formateur",
    texte: "Ses séances, ses salles, l’émargement de ses groupes.",
    teinte: "#9fd6ff",
    trace: "M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3M7 21l5-5 5 5",
  },
  {
    cle: "jury",
    nom: "Membre du jury",
    texte: "Les passages du jour, la grille, la délibération.",
    teinte: "#9fe3dc",
    trace: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  },
  {
    cle: "stagiaire",
    nom: "Stagiaire",
    texte: "Ses formations, son parcours, sa convention, ses signatures.",
    teinte: "#ffb3bd",
    trace: "M22 10L12 5 2 10l10 5zM6 12v5c3 3 9 3 12 0v-5M22 10v6",
  },
];

const html = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Couleurs de `app/globals.css` (DESIGN.md) : la page vit hors de l'application, elle les recopie
const STYLE = `
  :root { color-scheme: light dark; --fond: #f6f3fc; --carte: #fff; --encre: #231942; --encre2: #5f5587; --filet: #e6e1f1; --controle: #8f87ad; --survol: #f1ecfb; --action: #4a2b9c; --sur-action: #fff; --marque: #ffc933; --erreur: #b42318; }
  @media (prefers-color-scheme: dark) { :root { --fond: #0d0918; --carte: #221b36; --encre: #f4f1fc; --encre2: #b9b1d1; --filet: #3e345b; --controle: #8f86b0; --survol: #31294c; --action: #bda4ff; --sur-action: #231942; --erreur: #ff9c92; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 16px/1.5 Figtree, ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 560px; margin: 0 auto; padding: 24px 16px 40px; }
  @media (min-width: 640px) { main { padding-top: 64px; } }
  .marque { display: flex; align-items: center; gap: 10px; margin-bottom: 24px; font: 700 18px/1 Gabarito, ui-rounded, system-ui, sans-serif; }
  .marque b { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--marque); color: #231942; }
  h1 { margin: 0 0 4px; font: 700 26px/1.2 Gabarito, ui-rounded, system-ui, sans-serif; letter-spacing: -0.01em; }
  p { margin: 0; color: var(--encre2); }
  a { color: inherit; }
  svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
  :focus-visible { outline: 2px solid var(--action); outline-offset: 2px; }
  .roles { margin: 20px 0; padding: 0; overflow: hidden; border: 1px solid var(--filet); border-radius: 16px; background: var(--carte); list-style: none; }
  .roles li + li { border-top: 1px solid var(--filet); }
  .roles button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 10px 14px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .roles button:hover { background: var(--survol); }
  .roles button:focus-visible { outline-offset: -3px; border-radius: 16px; }
  .roles i { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 10px; color: #231942; }
  .roles div { flex: 1; min-width: 0; }
  .roles strong { display: block; font-weight: 600; }
  .roles span { display: block; color: var(--encre2); font-size: 14px; line-height: 1.4; }
  .roles .fleche { color: var(--encre2); }
  .note { font-size: 14px; }
  .code { display: grid; gap: 8px; margin-top: 20px; }
  .code label { font-size: 14px; font-weight: 600; }
  input { width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid var(--controle); border-radius: 12px; background: var(--carte); color: inherit; font: inherit; }
  .plein { min-height: 44px; margin-top: 8px; padding: 0 24px; border: 0; border-radius: 22px; background: var(--action); color: var(--sur-action); font: inherit; font-weight: 600; cursor: pointer; }
  .pied { display: flex; flex-wrap: wrap; align-items: center; gap: 0 20px; margin-top: 16px; padding-top: 8px; border-top: 1px solid var(--filet); font-size: 14px; }
  .pied a, .pied button { display: inline-flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-decoration-color: var(--controle); text-underline-offset: 3px; cursor: pointer; }
  .pied form { margin-left: auto; }
  .pied form button { padding: 0 16px; border: 1px solid var(--controle); border-radius: 22px; text-decoration: none; }
  .pied form button:hover { background: var(--survol); }
  .erreur { color: var(--erreur); font-size: 14px; }
`;
const icone = (trace, taille = 20, classe = "") =>
  `<svg aria-hidden="true" width="${taille}" height="${taille}" viewBox="0 0 24 24"${classe ? ` class="${classe}"` : ""}><path d="${trace}"/></svg>`;
const page = (titre, corps, entete = "") =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">${entete}<title>${html(titre)}</title><style>${STYLE}</style></head><body><main><div class="marque"><b aria-hidden="true">L</b>Lunedy</div>${corps}</main></body></html>`;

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
  // Une ancienne adresse de la démo, reliée au même conteneur, mène à la nouvelle
  const ailleurs = (requete) => {
    const hote = String(requete.headers["x-forwarded-host"] ?? requete.headers.host ?? "").split(",")[0].trim().toLowerCase();
    return hote && hote !== publique.host && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hote);
  };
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
          `<li><form method="post" action="/demo/entrer/${r.cle}">${champSuite(suite)}<button><i style="background:${r.teinte}">${icone(r.trace)}</i><div><strong>${html(r.nom)}</strong><span>${html(r.texte)}</span></div>${icone("M9 6l6 6-6 6", 18, "fleche")}</button></form></li>`,
      ).join(
        "",
      )}</ul><p class="note">Pour changer de rôle, revenez à cette page. Essayez tout : les données reviennent à neuf chaque nuit.</p><div class="pied"><a href="/demo/courriels">E-mails envoyés par la démo</a><a href="/connexion?voir">Page de connexion</a><form method="post" action="/demo/remettre"><button>Remettre à neuf</button></form></div>`,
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
      if (chemin !== "/api/sante" && ailleurs(requete)) {
        const lecture = ["GET", "HEAD"].includes(requete.method ?? "");
        return repondre(reponse, lecture ? 308 : 303, "", { location: lecture ? publique.origin + chemin + adresse.search : `${publique.origin}/demo` });
      }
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
