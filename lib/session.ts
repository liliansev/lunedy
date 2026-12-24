import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { type ApercuLu, type CibleApercu, COOKIE_APERCU, cheminDeMonCompte, cheminHorsApercu, ENTETE_CHEMIN, lireApercu, lireCookieApercu } from "@/lib/apercu";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// La personne réellement connectée (session Better-Auth). FORMATEUR (pack Qualiopi) : un intervenant qui voit et émarge
// les sessions qui lui sont confiées (espace /formateur), jamais l'administration. JURY (pack Qualiopi, épreuves de
// certification) : un juré extérieur qui note et signe les seuls passages où il est désigné (espace /jury).
export type RoleReel = "ADMIN" | "FORMATEUR" | "JURY" | "ELEVE";
export type UtilisateurReel = { id: string; nom: string; email: string; role: RoleReel };

// L'utilisateur pour qui la page se construit. `apercu` : l'admin regarde l'espace élève comme un membre du tag, ou comme
// un élève précis (lib/apercu.ts, `cible`), et l'utilisateur est alors son compte d'aperçu, un élève ; null hors aperçu. Toujours renseigné par ce module ;
// facultatif dans le type pour les objets construits à la main (filtre d'élève de lib/formation.ts), lus comme hors aperçu.
// Rôle ramené à ADMIN ou ELEVE : sur les contenus (formations, leçons, lives, commentaires), un formateur ou un juré a les
// droits d'un élève. Leurs droits propres (sessions confiées, passages de jury) se lisent sur l'utilisateur réel
// (exigerFormateur, peutAnimerSession, exigerJure).
export type UtilisateurCourant = Omit<UtilisateurReel, "role"> & { role: "ADMIN" | "ELEVE"; apercu?: { cible: CibleApercu } | null };

// Toute valeur inconnue devient ELEVE : un rôle ajouté en base sans être nommé ici ne donne jamais plus que les droits d'un élève.
const roleReel = (role: unknown): RoleReel => (role === "ADMIN" || role === "FORMATEUR" || role === "JURY" ? role : "ELEVE");

// Espace où chacun arrive après sa connexion (app/(auth)/connexion/arrivee/route.ts) et où « / » le renvoie (accueil de
// l'espace élève, components/formateur/redirection-formateur.tsx) : l'élève reste sur l'accueil.
export const espaceDuRole = (role: RoleReel) => (role === "ADMIN" ? "/admin" : role === "FORMATEUR" ? "/formateur" : role === "JURY" ? "/jury" : "/");

// Listes d'autorisation explicites (jamais « tout sauf ELEVE ») : un rôle nouveau n'entre nulle part sans y être nommé.
const estRoleFormateur = (role: RoleReel): role is "ADMIN" | "FORMATEUR" => role === "ADMIN" || role === "FORMATEUR";
// Rôles qui peuvent être désignés jurés d'un passage (la désignation elle-même : PassageJure, lib/qualiopi/jury/acces.ts)
export const estRoleJure = (role: RoleReel): role is "ADMIN" | "FORMATEUR" | "JURY" => role === "ADMIN" || role === "FORMATEUR" || role === "JURY";

// Lit la session une fois par requête. À appeler derrière un <Suspense> ou un loading.tsx :
// avec Cache Components, une lecture de requête hors limite est une erreur de build. `connection()` d'abord : Better-Auth
// lit l'heure (expiration de la session), interdite pendant le prérendu.
const lireSession = cache(async () => {
  const entetes = await headers();
  await connection();
  return auth.api.getSession({ headers: entetes });
});

// Toujours la session réelle, aperçu ou non : c'est elle qui décide des droits d'administration (exigerAdmin).
export const utilisateurReel = cache(async (): Promise<UtilisateurReel | null> => {
  const session = await lireSession();
  if (!session) return null;
  const { id, name, email, role } = session.user;
  return { id, nom: name, email, role: roleReel(role) };
});

// Aperçu demandé : le cookie `lms_apercu` (la clé d'un tag, ou « eleve:<identifiant> ») n'est honoré que pour un admin
// réellement connecté ; le compte d'aperçu se retrouve par l'identifiant de cet admin, jamais par le cookie. Un élève
// qui pose ce cookie à la main ne change rien. Lu aussi par les routes /api qui servent l'aperçu à la demande expresse de
// la page (attestation d'aperçu de « Mes documents »).
export const apercuDemande = cache(async (): Promise<ApercuLu | null> => {
  const reel = await utilisateurReel();
  if (reel?.role !== "ADMIN") return null;
  const demande = lireCookieApercu((await cookies()).get(COOKIE_APERCU)?.value);
  if (!demande) return null;
  return lireApercu(reel.id, demande);
});

// L'aperçu ne vaut que pour l'espace élève : proxy.ts pose le chemin demandé dans l'en-tête ENTETE_CHEMIN (toujours
// réécrit, jamais repris du navigateur). Sans cet en-tête (routes /api, hors du proxy), et pour l'administration,
// « Mon compte » et /api, l'admin reste lui-même. Une action serveur est postée sur l'adresse de la page qui l'appelle :
// celles de l'administration voient donc l'admin réel.
async function apercuApplicable() {
  const chemin = (await headers()).get(ENTETE_CHEMIN);
  if (chemin === null || cheminHorsApercu(chemin)) return false;
  return true;
}

// Aperçu en cours pour la bande de l'espace élève : `applique` faux sur « Mon compte », qui reste le compte de l'admin.
export const etatApercu = cache(async (): Promise<{ cible: CibleApercu; applique: boolean } | null> => {
  const apercu = await apercuDemande();
  if (!apercu) return null;
  return { cible: apercu.cible, applique: await apercuApplicable() };
});

// Même objet pour toute la requête : les fonctions mises en cache avec `cache()` le reçoivent en argument.
// En aperçu, le compte d'aperçu (rôle ELEVE) : tout l'espace élève (formations, lives, espaces, vitrines, recherche) se
// construit pour lui, et ses actions sont les siennes.
export const utilisateurCourant = cache(async (): Promise<UtilisateurCourant | null> => {
  const reel = await utilisateurReel();
  if (!reel) return null;
  if (reel.role === "ADMIN" && (await apercuApplicable())) {
    const apercu = await apercuDemande();
    if (apercu) return { ...apercu.compte, role: "ELEVE", apercu: { cible: apercu.cible } };
  }
  return { ...reel, role: reel.role === "ADMIN" ? "ADMIN" : "ELEVE", apercu: null };
});

// Navigation de l'espace élève (barre latérale, tiroir, barre d'onglets du bas, compte au pied) : en aperçu, le compte
// d'aperçu aussi sur les onglets de « Mon compte » qui restent ceux de l'admin (Profil, Factures, Préférences, Données),
// pour que la barre ne change pas d'un onglet à l'autre ; seule la page est « en pause », comme la bande le dit
// (2026-12-11). Pour lire et afficher seulement : une action passe toujours par utilisateurCourant().
export const utilisateurNavigation = cache(async (): Promise<UtilisateurCourant | null> => {
  const reel = await utilisateurReel();
  if (reel?.role === "ADMIN") {
    const chemin = (await headers()).get(ENTETE_CHEMIN);
    if (chemin !== null && cheminDeMonCompte(chemin)) {
      const apercu = await apercuDemande();
      if (apercu) return { ...apercu.compte, role: "ELEVE", apercu: { cible: apercu.cible } };
    }
  }
  return utilisateurCourant();
});

export async function exigerUtilisateur(): Promise<UtilisateurCourant> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) redirect("/connexion");
  return utilisateur;
}

// Sur l'utilisateur réel, jamais sur l'aperçu : rien ne passe par le compte d'aperçu pour entrer dans l'administration,
// et un aperçu en cours n'en ferme pas l'accès.
export async function exigerAdmin(): Promise<UtilisateurCourant> {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) redirect("/connexion");
  // Introuvable plutôt qu'interdit : un élève n'a pas à savoir que l'admin existe.
  if (utilisateur.role !== "ADMIN") notFound();
  return { ...utilisateur, role: "ADMIN", apercu: null };
}

// Espace formateur (/formateur) : un formateur, ou un admin (qui anime aussi des sessions). Toujours sur l'utilisateur
// réel : l'aperçu d'un admin ne change rien ici. Sans session, la connexion ; pour un élève ou un juré, l'adresse n'existe pas.
export async function exigerFormateur(): Promise<UtilisateurReel & { role: "ADMIN" | "FORMATEUR" }> {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) redirect("/connexion");
  if (!estRoleFormateur(utilisateur.role)) notFound();
  return { ...utilisateur, role: utilisateur.role };
}

// Espace jury (/jury) : un juré extérieur, ou un formateur ou un admin désigné juré d'un passage. Le rôle seul ouvre
// l'espace ; chaque passage se vérifie ensuite (passagePourJure, lib/qualiopi/jury/acces.ts). Toujours sur l'utilisateur
// réel. Sans session, la connexion ; pour un élève, l'adresse n'existe pas.
export async function exigerJure(): Promise<UtilisateurReel & { role: "ADMIN" | "FORMATEUR" | "JURY" }> {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) redirect("/connexion");
  if (!estRoleJure(utilisateur.role)) notFound();
  return { ...utilisateur, role: utilisateur.role };
}

// Peut-il voir et émarger cette session ? L'admin : toujours (si elle existe) ; le formateur : seulement s'il est parmi
// les formateurs de la session ; un élève ou un juré : jamais. Revérifié en première ligne de chaque action de l'espace formateur.
export async function peutAnimerSession(utilisateur: Pick<UtilisateurReel, "id" | "role"> | null, sessionId: string) {
  if (!utilisateur || !estRoleFormateur(utilisateur.role)) return false;
  const where = utilisateur.role === "ADMIN" ? { id: sessionId } : { id: sessionId, formateurs: { some: { userId: utilisateur.id } } };
  return (await prisma.sessionFormation.count({ where })) > 0;
}
