// Marque blanche : calcul de la marque à partir des variables MARQUE_* et FONCTION_* (validées dans lib/env.ts).
// Module sans dépendance, partagé entre serveur et navigateur : lib/marque.ts le nourrit de l'environnement du serveur,
// next.config.ts en recopie les valeurs de la construction dans NEXT_PUBLIC_MARQUE pour les rares modules qui n'ont ni
// le serveur ni le contexte de components/marque.tsx (erreur racine, schémas partagés, adresse de contact par défaut).
// Sans aucune variable, la marque est Lunedy.

export type ValeursMarque = {
  MARQUE_NOM?: string;
  MARQUE_NOM_COURT?: string;
  MARQUE_DESCRIPTION?: string;
  MARQUE_LOGO_URL?: string;
  MARQUE_ICONES_DIR?: string;
  MARQUE_ACCENT?: string;
  MARQUE_SITE_URL?: string;
  MARQUE_CONTACT?: string;
  MARQUE_HEBERGEUR?: string;
  MARQUE_CGV_URL?: string;
  MARQUE_CONFIDENTIALITE_URL?: string;
  STRIPE_PORTAIL_URL?: string;
  FONCTION_LAB?: string;
  FONCTION_CIRCLE?: string;
  BETTER_AUTH_URL?: string;
  EMAIL_FROM?: string;
};

// Clés recopiées par next.config.ts (aucune n'est un secret)
export const CLES_MARQUE = [
  "MARQUE_NOM",
  "MARQUE_NOM_COURT",
  "MARQUE_DESCRIPTION",
  "MARQUE_LOGO_URL",
  "MARQUE_ICONES_DIR",
  "MARQUE_ACCENT",
  "MARQUE_SITE_URL",
  "MARQUE_CONTACT",
  "MARQUE_HEBERGEUR",
  "MARQUE_CGV_URL",
  "MARQUE_CONFIDENTIALITE_URL",
  "STRIPE_PORTAIL_URL",
  "FONCTION_LAB",
  "FONCTION_CIRCLE",
  "BETTER_AUTH_URL",
  "EMAIL_FROM",
] as const satisfies readonly (keyof ValeursMarque)[];

// Couleur d'accent : remplace l'accent de la marque (--marque et ses tons de app/globals.css, pêche par défaut depuis le
// 2026-12-10). `couleur` est un aplat sous un texte `encre` (noir ou blanc, le plus contrasté au sens WCAG) ; `trait`
// (progression, onglet choisi, case cochée, focus) et `texte` (liens, icônes actives) sont la même teinte poussée
// jusqu'à 3:1 et 4,5:1 contre les gris de l'app, dans chaque thème.
export type Accent = {
  couleur: string;
  encre: string;
  survol: string;
  voile: string;
  voileSombre: string;
  trait: string;
  traitSombre: string;
  texte: string;
  texteSombre: string;
  surligneur: string;
  surligneurSombre: string;
  selection: string;
  selectionSombre: string;
};

export type LienLegal = { cle: "confidentialite" | "cgv" | "mentions"; libelle: string; href: string };

export type Marque = {
  nom: string;
  nomCourt: string;
  // Titre par défaut des onglets et du manifeste
  titre: string;
  description: string;
  // Image du logo (chemin de public/ ou https) ; sans elle, le monogramme
  logo: string | null;
  // Initiale du monogramme (première lettre ou chiffre du nom)
  initiale: string;
  // null : l'accent par défaut de app/globals.css
  accent: Accent | null;
  // Site de l'organisme (lien du logo des pages publiques, retour après la suppression du compte)
  site: { url: string; hote: string } | null;
  // Adresse de contact par défaut, avant tout réglage dans /admin/reglages
  contact: string;
  hebergeur: string | null;
  liensLegaux: LienLegal[];
  // Nom de fichier et d'identifiant, sans accent ni espace (« forma-coop ») : exports, agendas
  identifiant: string;
  // Domaine de l'application, montré devant l'adresse d'une formation (« cours.exemple.fr/formations/ »)
  domaineApp: string;
  // Adresse de l'application (BETTER_AUTH_URL), pour les liens absolus des e-mails
  urlApp: string | null;
  // Portail client Stripe (factures, carte, résiliation) ; null : pas de lien
  portailStripe: string | null;
  // Icônes de l'appli installable et des onglets
  icones: { favicon: string; svg: string | null; apple: string; manifeste: { src: string; sizes: string; type: string; purpose?: "maskable" }[] };
  // Préfixe des en-têtes des appels d'URL des automatisations (X-…-Signature)
  prefixeEntetes: string;
  // Fonctions facultatives : abonnement mensuel « Le Lab » ; textes sur une migration depuis Circle
  lab: boolean;
  circle: boolean;
};

const NOM_PAR_DEFAUT = "Lunedy";
const ENCRE = "#17150f";
const BLANC = "#ffffff";
const FOND_SOMBRE = "#111111";
const TEXTE_SOMBRE = "#f2f2f2";

// ---------- Couleurs ----------

type Rvb = [number, number, number];

export function hexVersRvb(hex: string): Rvb | null {
  const brut = hex.trim().replace(/^#/, "");
  const long = brut.length === 3 ? [...brut].map((c) => c + c).join("") : brut;
  if (!/^[0-9a-f]{6}$/i.test(long)) return null;
  return [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)) as Rvb;
}

const rvbVersHex = (c: Rvb) =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

// Luminance relative (WCAG 2.x)
function luminance([r, v, b]: Rvb) {
  const canal = (x: number) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(v) + 0.0722 * canal(b);
}

export function contraste(a: string, b: string) {
  const ca = hexVersRvb(a);
  const cb = hexVersRvb(b);
  if (!ca || !cb) return 1;
  const [claire, sombre] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
  return (claire + 0.05) / (sombre + 0.05);
}

// `part` de `a`, le reste de `b` (comme color-mix(in srgb, a part, b))
function melanger(a: string, b: string, part: number) {
  const ca = hexVersRvb(a)!;
  const cb = hexVersRvb(b)!;
  return rvbVersHex(ca.map((v, i) => v * part + cb[i] * (1 - part)) as Rvb);
}

const translucide = (hex: string, alpha: number) => {
  const [r, v, b] = hexVersRvb(hex)!;
  return `rgb(${r} ${v} ${b} / ${Math.round(alpha * 100)}%)`;
};

// Gris de l'app contre lesquels l'accent doit se lire (carte, papier, bande, survol, choisi, rail), par thème
const GRIS_CLAIR = ["#ffffff", "#fcfcfc", "#f5f5f6", "#f1f1f3", "#ebebed", "#e7e7ea", "#ededef"];
const GRIS_SOMBRE = ["#161618", "#101011", "#202023", "#28282c", "#2c2c30", "#333338", "#3a3a3d"];

// Pousse une couleur vers `vers` (noir ou blanc) jusqu'à `cible` contre tous les `fonds`
function pousser(couleur: string, vers: string, fonds: string[], cible: number) {
  let resultat = couleur;
  for (let part = 1; part > 0 && Math.min(...fonds.map((f) => contraste(resultat, f))) < cible; part -= 0.02) {
    resultat = melanger(couleur, vers, Math.max(0, part));
  }
  return resultat;
}

// Encre lisible sur l'accent : noire ou blanche, la plus contrastée (WCAG)
export function encreSur(fond: string) {
  return contraste(fond, ENCRE) >= contraste(fond, BLANC) ? ENCRE : BLANC;
}

export function calculerAccent(hex: string): Accent | null {
  const rvb = hexVersRvb(hex);
  if (!rvb) return null;
  const couleur = rvbVersHex(rvb);
  const encre = encreSur(couleur);
  // Survol : un cran vers le blanc sous une encre noire (comme #ffd470 pour #ffc23d), vers le noir sous une encre
  // blanche ; on garde la couleur si le survol perdait le contraste de l'encre.
  const survolBrut = encre === ENCRE ? melanger(couleur, BLANC, 0.7) : melanger(couleur, "#000000", 0.85);
  const survol = contraste(survolBrut, encre) >= Math.min(4.5, contraste(couleur, encre)) ? survolBrut : couleur;
  // Surligneur du thème clair : le texte (encre noire) le traverse ; s'il y est illisible, on éclaircit l'accent
  // jusqu'à 4,5:1.
  let surligneur = couleur;
  let part = 1;
  while (contraste(surligneur, ENCRE) < 4.5 && part > 0) {
    part -= 0.05;
    surligneur = melanger(couleur, BLANC, Math.max(0, part));
  }
  // Surligneur du sombre : accent translucide sous un texte clair, au plus 38 % (comme le jaune), moins s'il l'éblouit
  let alpha = 0.38;
  while (alpha > 0.1 && contraste(melanger(couleur, FOND_SOMBRE, alpha), TEXTE_SOMBRE) < 4.5) alpha -= 0.04;
  return {
    couleur,
    encre,
    survol,
    voile: melanger(couleur, BLANC, 0.22),
    voileSombre: melanger(couleur, FOND_SOMBRE, 0.15),
    trait: pousser(couleur, "#000000", GRIS_CLAIR, 3),
    traitSombre: pousser(couleur, BLANC, GRIS_SOMBRE, 3),
    texte: pousser(couleur, "#000000", GRIS_CLAIR, 4.6),
    texteSombre: pousser(couleur, BLANC, GRIS_SOMBRE, 4.6),
    surligneur,
    surligneurSombre: translucide(couleur, alpha),
    selection: translucide(surligneur, 0.55),
    selectionSombre: translucide(couleur, Math.min(0.3, alpha)),
  };
}

// Variables de app/globals.css remplacées par l'accent. `html:root` et `html.dark` l'emportent sur `:root` et `.dark`
// de la feuille, dans cet ordre (le thème sombre de <html> après le clair) ; `html .dark` couvre les sous-arbres
// sombres (barre d'administration, toile des automatisations).
export function cssAccent(accent: Accent) {
  const aplat = `--marque:${accent.couleur};--on-marque:${accent.encre};--marque-survol:${accent.survol}`;
  const clair = `${aplat};--marque-voile:${accent.voile};--marque-trait:${accent.trait};--marque-texte:${accent.texte};--surligneur:${accent.surligneur};--selection:${accent.selection}`;
  const sombre = `${aplat};--marque-voile:${accent.voileSombre};--marque-trait:${accent.traitSombre};--marque-texte:${accent.texteSombre};--surligneur:${accent.surligneurSombre};--selection:${accent.selectionSombre}`;
  return `html:root{${clair}}html.dark,html .dark{${sombre}}`;
}

// ---------- Marque ----------

const propre = (v: string | undefined) => v?.trim() || undefined;

function interrupteur(v: string | undefined, defaut: boolean) {
  const brut = propre(v)?.toLowerCase();
  if (brut === "1" || brut === "true" || brut === "oui") return true;
  if (brut === "0" || brut === "false" || brut === "non") return false;
  return defaut;
}

function hoteDe(url: string | undefined) {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

// Adresse seule d'un expéditeur « Nom <adresse> »
function adresseDe(expediteur: string | undefined) {
  if (!expediteur) return null;
  const adresse = expediteur.match(/<([^>]+)>/)?.[1] ?? expediteur;
  return /^[^\s@]+@[^\s@]+$/.test(adresse.trim()) ? adresse.trim() : null;
}

export function identifiantDe(nom: string) {
  const brut = nom
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return brut || "formation";
}

export function initialeDe(nom: string) {
  const lettre = [...nom.trim()].find((c) => /[\p{L}\p{N}]/u.test(c));
  return (lettre ?? "?").toLocaleUpperCase("fr");
}

const typeImage = (src: string) => {
  const ext = src.split("?")[0].split(".").pop()?.toLowerCase();
  return ext === "svg"
    ? "image/svg+xml"
    : ext === "png"
      ? "image/png"
      : ext === "webp"
        ? "image/webp"
        : ext === "jpg" || ext === "jpeg"
          ? "image/jpeg"
          : "image/png";
};

export const CHEMIN_MONOGRAMME = "/marque/monogramme.svg";

export function construireMarque(v: ValeursMarque): Marque {
  const nomSaisi = propre(v.MARQUE_NOM);
  const nom = nomSaisi ?? NOM_PAR_DEFAUT;
  const nomCourt = propre(v.MARQUE_NOM_COURT) ?? nom;
  const urlApp = propre(v.BETTER_AUTH_URL)?.replace(/\/+$/, "") ?? null;
  const siteUrl = propre(v.MARQUE_SITE_URL)?.replace(/\/+$/, "");
  const siteHote = hoteDe(siteUrl);
  const logo = propre(v.MARQUE_LOGO_URL) ?? null;
  const iconesDir = propre(v.MARQUE_ICONES_DIR)?.replace(/\/+$/, "");
  const accent = propre(v.MARQUE_ACCENT) ? calculerAccent(v.MARQUE_ACCENT!) : null;

  // Pages légales : les pages publiques de /connexion, bâties depuis l'identité de la société réglée dans
  // l'administration (mentions légales, CGV, confidentialité), sauf CGV et politique de confidentialité données par
  // MARQUE_CGV_URL et MARQUE_CONFIDENTIALITE_URL.
  const pageLegale = (chemin: string) => `${urlApp ?? ""}/connexion/${chemin}`;
  const liensLegaux: LienLegal[] = [
        { cle: "confidentialite", libelle: "Confidentialité", href: propre(v.MARQUE_CONFIDENTIALITE_URL) ?? pageLegale("confidentialite") },
        { cle: "cgv", libelle: "CGV", href: propre(v.MARQUE_CGV_URL) ?? pageLegale("cgv") },
        { cle: "mentions", libelle: "Mentions légales", href: pageLegale("mentions-legales") },
      ];

  // Icônes : le dossier donné, à défaut le logo, à défaut le monogramme (app/marque).
  const icones: Marque["icones"] =
    iconesDir
        ? {
            favicon: `${iconesDir}/icone-192.png`,
            svg: null,
            apple: `${iconesDir}/icone-192.png`,
            manifeste: [
              { src: `${iconesDir}/icone-192.png`, sizes: "192x192", type: "image/png" },
              { src: `${iconesDir}/icone-512.png`, sizes: "512x512", type: "image/png" },
              { src: `${iconesDir}/icone-masquable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
            ],
          }
        : {
            favicon: logo ?? CHEMIN_MONOGRAMME,
            svg: logo ? null : CHEMIN_MONOGRAMME,
            apple: logo ?? CHEMIN_MONOGRAMME,
            manifeste: [{ src: logo ?? CHEMIN_MONOGRAMME, sizes: "any", type: logo ? typeImage(logo) : "image/svg+xml" }],
          };

  return {
    nom,
    nomCourt,
    titre: `${nom}, espace de formation`,
    description: propre(v.MARQUE_DESCRIPTION) ?? `Vos formations ${nom}\u202f: leçons, progression et lives.`,
    logo,
    initiale: initialeDe(nom),
    accent,
    site: siteUrl && siteHote ? { url: siteUrl, hote: siteHote } : null,
    contact: propre(v.MARQUE_CONTACT) ?? adresseDe(v.EMAIL_FROM) ?? "",
    hebergeur: propre(v.MARQUE_HEBERGEUR) ?? null,
    liensLegaux,
    identifiant: identifiantDe(nomCourt),
    domaineApp: hoteDe(urlApp ?? undefined) ?? "localhost",
    urlApp,
    portailStripe: propre(v.STRIPE_PORTAIL_URL) ?? null,
    icones,
    prefixeEntetes: "X-Formation",
    lab: interrupteur(v.FONCTION_LAB, false),
    circle: interrupteur(v.FONCTION_CIRCLE, false),
  };
}

// Marque figée à la construction (next.config.ts) : pour les modules sans serveur ni contexte. Ailleurs, lib/marque.ts
// (serveur) ou useMarque() (navigateur).
let duBuild: Marque | null = null;
export function marqueDuBuild(): Marque {
  if (duBuild) return duBuild;
  let valeurs: ValeursMarque = {};
  try {
    valeurs = JSON.parse(process.env.NEXT_PUBLIC_MARQUE || "{}") as ValeursMarque;
  } catch (erreur) {
    // Valeur illisible : la marque d'origine, et c'est dit (instrumentation.ts compare aussi avec la marque du serveur)
    console.error("[marque] NEXT_PUBLIC_MARQUE illisible : marque d'origine utilisée", erreur);
  }
  duBuild = construireMarque(valeurs);
  return duBuild;
}
