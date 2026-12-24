import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { origineDuChat, permissions, politiqueContenu } from "@/lib/entetes-securite";
import { statutDeLHote } from "@/lib/organisme/hotes";

// Chemin demandé, transmis à lib/session.ts : l'aperçu d'un admin (« Afficher en tant que membre », lib/apercu.ts) ne
// vaut que pour l'espace élève, jamais pour /admin ni pour ses actions serveur (postées sur l'adresse de la page).
// Même nom que ENTETE_CHEMIN de lib/apercu.ts, que le proxy ne charge pas (il lit la base).
const ENTETE_CHEMIN = "x-lms-chemin";

// Un chemin mal encodé (lien tronqué au milieu d'un « % ») ferait répondre à Next sa page 400, blanche et en anglais :
// chaque segment doit se décoder comme Next décode les paramètres.
function cheminLisible(chemin: string) {
  try {
    for (const segment of chemin.split("/")) decodeURIComponent(segment);
    return true;
  } catch {
    return false;
  }
}

// Pages publiques (app/(public)) : programme d'une formation et indicateurs de résultats (Qualiopi), vérification d'une
// attestation éditée par un élève (numéro imprimé sur le PDF), lisibles sans session.
const PUBLIQUES = /^\/(?:programme\/[^/]+|indicateurs|attestations\/[^/]+|emargement\/[^/]+|convention\/[^/]+)\/?$/;

// Vérification optimiste : sans cookie de session, direction la connexion. La vraie vérification (session valide, rôle)
// se fait côté serveur, près des données. Plusieurs organismes : avant tout, l'hôte doit être celui d'un organisme
// actif. Inconnu, suspendu ou archivé : 404 ; en création ou migration échouée : 503. /api/sante reste ouvert
// (surveillance).
function refusOrganisme(request: NextRequest) {
  // Le webhook Connect lit son organisme dans l'événement (app/api/webhooks/stripe-connect), pas dans l'hôte
  const libre = request.nextUrl.pathname === "/api/sante" || request.nextUrl.pathname === "/api/webhooks/stripe-connect";
  if (!process.env.REGISTRE_DATABASE_URL?.trim() || libre) return null;
  const statut = statutDeLHote(request.headers.get("host"));
  if (statut === "ACTIF" || statut === "NON_CHARGE") return null;
  const indisponible = statut === "EN_CREATION" || statut === "MIGRATION_ECHEC";
  return new NextResponse(indisponible ? "Espace en cours de préparation." : "Page introuvable.", {
    status: indisponible ? 503 : 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...(indisponible ? { "Retry-After": "300" } : {}) },
  });
}

// Chemins que la vérification de session ne concerne pas : le proxy ne fait pour eux que le contrôle de l'organisme
const HORS_SESSION = /^\/(?:connexion|_next\/|favicon\.ico$)|\.(?:svg|png|jpg|jpeg|webp|ico|txt|xml|webmanifest)$/;

// Anciennes adresses de l'application : les pages redirigent vers l'adresse actuelle (BETTER_AUTH_URL), même chemin.
// /api/* reste servi tel quel : le webhook Stripe, l'API d'accès et les flux d'agenda déjà abonnés gardent leur
// ancienne adresse sans suivre de redirection.
const ANCIENS_HOTES = new Set(
  (process.env.ANCIENS_HOTES ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
);
function versAdresseActuelle(request: NextRequest) {
  if (!ANCIENS_HOTES.size || request.nextUrl.pathname.startsWith("/api/")) return null;
  const hote = request.headers.get("host")?.split(":")[0].toLowerCase();
  const actuelle = process.env.BETTER_AUTH_URL?.trim();
  if (!hote || !actuelle || !ANCIENS_HOTES.has(hote)) return null;
  const cible = new URL(request.nextUrl.pathname + request.nextUrl.search, actuelle);
  return NextResponse.redirect(cible, 308);
}

// Liste des élèves : à /admin jusqu'au 2026-12-06, à /admin/eleves depuis (l'Accueil a pris /admin). Une adresse de
// l'ancienne liste (recherche, filtre, « Voir les membres » d'une automatisation, lien d'un e-mail d'alerte) y mène.
const PARAMETRES_LISTE = ["q", "filtre", "tag", "etiquette", "concerne", "page", "tri"];
function versListeEleves(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/admin" || !PARAMETRES_LISTE.some((p) => searchParams.has(p))) return null;
  const cible = request.nextUrl.clone();
  cible.pathname = "/admin/eleves";
  return NextResponse.redirect(cible, 308);
}

// En-têtes de sécurité des pages (lib/entetes-securite.ts). Pas sur /api : des données, des fichiers et des redirections.
const CHAT = origineDuChat();
const POLITIQUE = politiqueContenu({ chat: CHAT, local: process.env.BETTER_AUTH_URL?.trim().startsWith("http://") });
const PERMISSIONS = permissions(CHAT);
function proteger(reponse: NextResponse) {
  reponse.headers.set("Content-Security-Policy", POLITIQUE);
  reponse.headers.set("Permissions-Policy", PERMISSIONS);
  return reponse;
}

export function proxy(request: NextRequest) {
  const ancienne = versAdresseActuelle(request) ?? versListeEleves(request);
  if (ancienne) return ancienne;
  const refus = refusOrganisme(request);
  if (refus) return refus;
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();
  if (HORS_SESSION.test(request.nextUrl.pathname)) return proteger(NextResponse.next());
  // Chemin mal encodé : la page introuvable maison (404, cadre public) à la même adresse, avec ou sans session, sous
  // /admin aussi. Pas l'attrape-tout de l'administration : une route à paramètres relit l'adresse d'origine et échoue (500).
  if (!cheminLisible(request.nextUrl.pathname)) {
    const cible = "/introuvable";
    const entetes = new Headers(request.headers);
    entetes.set(ENTETE_CHEMIN, cible);
    return proteger(NextResponse.rewrite(new URL(cible, request.url), { request: { headers: entetes } }));
  }
  if (getSessionCookie(request)) {
    // Toujours réécrit ici : une valeur envoyée par le navigateur ne passe pas.
    const entetes = new Headers(request.headers);
    entetes.set(ENTETE_CHEMIN, request.nextUrl.pathname);
    return proteger(NextResponse.next({ request: { headers: entetes } }));
  }
  if (PUBLIQUES.test(request.nextUrl.pathname)) return proteger(NextResponse.next());
  const url = new URL("/connexion", request.url);
  const suite = request.nextUrl.pathname + request.nextUrl.search;
  if (suite !== "/") url.searchParams.set("suite", suite);
  return NextResponse.redirect(url);
}

export const config = {
  // Tout sauf les fichiers de construction : l'hôte se contrôle aussi sur /api et /connexion
  matcher: ["/((?!_next/static|_next/image).*)"],
};
