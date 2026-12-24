import "server-only";
import { verifyJWT } from "better-auth/crypto";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { suiteSure } from "@/lib/validations/connexion";
import { origineAutorisee } from "@/lib/organisme/contexte";
import { secretOrganisme } from "@/lib/organisme/secret";

// Lectures des pages publiques sous /connexion : ce que désigne un lien reçu par e-mail, SANS le consommer. Le jeton ne
// sert qu'au clic de l'élève, par la route de Better-Auth (les antivirus des messageries ouvrent les liens avant lui) ;
// ici, on se contente de lire, pour montrer l'adresse en jeu et dire tout de suite qu'un lien ne vaut plus rien.
// Rien n'est écrit, et la configuration de Better-Auth (lib/auth.ts) n'est pas touchée.

// « b•••@exemple.fr » : de quoi se reconnaître sans livrer l'adresse à qui tient le lien.
export function masquerAdresse(email: string) {
  const arobase = email.lastIndexOf("@");
  if (arobase < 1) return "•••";
  return `${email[0]}•••${email.slice(arobase)}`;
}

// N'accepte qu'une adresse de vérification de ce site (la page ne sert pas de redirection ouverte), avec son jeton.
function verificationDuSite(brut: unknown, chemin: string) {
  if (typeof brut !== "string") return null;
  try {
    const url = new URL(brut);
    const jeton = url.searchParams.get("token");
    return origineAutorisee(url.origin) && url.pathname === chemin && jeton ? { url, jeton } : null;
  } catch {
    return null;
  }
}

// ——— Lien de connexion (plugin magic link de Better-Auth, page /connexion/lien)

export type LienConnexion =
  // Adresse illisible ou incomplète (messagerie qui coupe les longues adresses)
  | { etat: "coupe" }
  // Jeton inconnu (déjà servi, ou effacé à l'expiration) ou expiré ; `suite` : la page où l'élève allait
  | { etat: "perime"; suite: string }
  | { etat: "valide"; lien: string; adresse: string };

// Le plugin range chaque jeton dans la table `verification` sous l'identifiant `magic-link:<jeton>` (stockage en clair,
// option `storeToken` par défaut ; plugin 1.7) avec `{ type: "magic-link", email }` en valeur, et le consomme au clic
// (consumeVerificationValue). Ici, un simple SELECT par Prisma : ni les fonctions de Better-Auth (findVerificationValue
// efface au passage les jetons expirés de tout le monde), ni écriture.
function emailDuJeton(valeur: string) {
  try {
    const lu: unknown = JSON.parse(valeur);
    if (typeof lu !== "object" || lu === null) return null;
    const { type, email } = lu as { type?: unknown; email?: unknown };
    return type === "magic-link" && typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

export async function lireLienConnexion(brut: unknown): Promise<LienConnexion> {
  await connection();
  const lu = verificationDuSite(brut, "/api/auth/magic-link/verify");
  if (!lu) return { etat: "coupe" };
  const suite = suiteSure(lu.url.searchParams.get("callbackURL"));
  const ligne = await prisma.verification.findFirst({
    where: { identifier: `magic-link:${lu.jeton}` },
    orderBy: { createdAt: "desc" },
    select: { value: true, expiresAt: true },
  });
  const email = ligne && ligne.expiresAt > new Date() ? emailDuJeton(ligne.value) : null;
  if (!email) return { etat: "perime", suite };
  return { etat: "valide", lien: lu.url.toString(), adresse: masquerAdresse(email) };
}

// ——— Lien de confirmation d'une nouvelle adresse (« Mon compte », page /connexion/adresse)

export type LienAdresse =
  | { etat: "coupe" }
  // Signature fausse ou jeton expiré (1 h, emailVerification.expiresIn)
  | { etat: "perime" }
  // L'adresse a déjà été changée par ce lien (le jeton reste signé, mais l'ancienne adresse n'existe plus)
  | { etat: "deja_fait"; adresse: string }
  | { etat: "valide"; lien: string; adresse: string };

// Better-Auth signe ce jeton (JWT HS256, secret de l'organisme) avec l'adresse actuelle (`email`) et la nouvelle (`updateTo`) ;
// il n'est rangé nulle part : le vérifier ne consomme rien. La nouvelle adresse est montrée en entier : le lien a été
// envoyé à cette boîte, et l'élève doit pouvoir relever une faute de frappe avant de confirmer.
export async function lireLienAdresse(brut: unknown): Promise<LienAdresse> {
  await connection();
  const lu = verificationDuSite(brut, "/api/auth/verify-email");
  if (!lu) return { etat: "coupe" };
  const charge = await verifyJWT(lu.jeton, secretOrganisme());
  const actuelle = typeof charge?.email === "string" ? charge.email.toLowerCase() : null;
  const nouvelle = typeof charge?.updateTo === "string" ? charge.updateTo.toLowerCase() : null;
  if (!actuelle || !nouvelle) return { etat: "perime" };
  const [avant, apres] = await Promise.all([
    prisma.user.findUnique({ where: { email: actuelle }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: nouvelle }, select: { id: true } }),
  ]);
  if (!avant) return apres ? { etat: "deja_fait", adresse: nouvelle } : { etat: "perime" };
  return { etat: "valide", lien: lu.url.toString(), adresse: nouvelle };
}

// ——— Page de bienvenue après un paiement, sans session

// Ce que cette session de paiement a ouvert, une fois le webhook passé : l'offre, et l'adresse (masquée) du compte où part
// le lien ; null avant. L'identifiant de session (cs_…, ch_…), impossible à deviner, n'est connu que de qui vient de payer.
export async function ouvertParLePaiement(session: string): Promise<{ offre: string; adresse: string } | null> {
  await connection();
  const acces = await prisma.acces.findFirst({
    where: { reference: session, offreId: { not: null } },
    select: { user: { select: { email: true } }, offre: { select: { nom: true } } },
  });
  return acces?.offre ? { offre: acces.offre.nom, adresse: masquerAdresse(acces.user.email) } : null;
}
