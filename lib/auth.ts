import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { after } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";
import { emailNouvelleAdresse } from "@/emails/compte";
import { emailLienConnexion, type MerciEmail } from "@/emails/lien-connexion";
import { merciDeLOffre } from "@/lib/merci";
import { prisma } from "@/lib/db";
import { envoyerEmail } from "@/lib/email";
import { googleDe } from "@/lib/organisme/google";
import { secretOrganisme } from "@/lib/organisme/secret";
import { clientPrisma } from "@/lib/organisme/clients";
import { organismeCourant } from "@/lib/organisme/contexte";
import { type Organisme, urlDe } from "@/lib/organisme/registre";
import { offreDuTag } from "@/lib/tags";
import { DUREE_LIEN, DUREE_LIEN_ACHAT } from "@/lib/validations/connexion";

// Le lien de l'e-mail mène à une page intermédiaire avec un bouton : les antivirus de messagerie
// (Safe Links d'Outlook, Proofpoint) ouvrent les liens avant l'élève et brûleraient sinon le jeton à usage unique.
// Même protection pour la confirmation d'une nouvelle adresse (« Mon compte »), sur sa propre page.
function lienProtege(urlVerification: string, chemin = "/connexion/lien") {
  const page = new URL(chemin, organismeCourant().urlApp);
  page.searchParams.set("u", urlVerification);
  return page.toString();
}

// Donne à un lien déjà créé la durée d'un lien d'achat. Better-Auth n'a qu'une durée pour tous ses liens, mais il écrit
// le jeton en base (table `verification`) avant d'appeler sendMagicLink, et relit cette échéance au clic : la repousser
// ici suffit. Rend la durée réelle du lien, celle que dit l'e-mail.
async function allongerLien(jeton: string) {
  const { count } = await prisma.verification.updateMany({
    where: { identifier: `magic-link:${jeton}` },
    data: { expiresAt: new Date(Date.now() + DUREE_LIEN_ACHAT.secondes * 1000) },
  });
  return count > 0 ? DUREE_LIEN_ACHAT : DUREE_LIEN;
}

// `jeton` : fourni pour un envoi décidé par le serveur seulement. Une demande venue du formulaire public ne le donne pas :
// elle peut porter n'importe quelles métadonnées, et ne doit pas pouvoir allonger la vie d'un lien.
async function envoyerLienMagique(email: string, url: string, metadata: Record<string, unknown> | undefined, jeton?: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, name: true } });
  // E-mail inconnu : rien n'est envoyé, et la réponse reste la même pour ne rien révéler.
  if (!user) return;

  // Les métadonnées peuvent venir du client : on n'en garde qu'un identifiant d'offre ou de tag dont l'accès est vérifié
  // en base. L'e-mail d'accueil nomme ce que l'élève a acheté : le nom public de l'offre (un achat ouvre plusieurs tags,
  // un seul e-mail), sinon les titres des formations ouvertes par le tag, jamais son nom interne.
  let bienvenue: string | undefined;
  let merci: MerciEmail | null = null;
  const offreId = typeof metadata?.offreId === "string" ? metadata.offreId : undefined;
  const tagId = typeof metadata?.tagId === "string" ? metadata.tagId : undefined;
  if (offreId) {
    const acces = await prisma.acces.findFirst({
      where: { userId: user.id, offreId, retireLe: null },
      select: { offre: { select: { nom: true, merciMessage: true, merciBoutonLibelle: true, merciBoutonUrl: true } } },
    });
    bienvenue = acces?.offre?.nom;
    // Après l'achat : seulement l'e-mail d'un achat (un participant ajouté par l'admin reçoit l'e-mail habituel).
    const lu = metadata?.achat === true && acces?.offre ? merciDeLOffre(acces.offre) : null;
    if (lu)
      merci = {
        message: lu.message,
        bouton: lu.bouton ? { libelle: lu.bouton.libelle, url: new URL(lu.bouton.url, organismeCourant().urlApp).toString() } : null,
      };
  } else if (tagId) {
    const acces = await prisma.acces.findFirst({
      where: { userId: user.id, tagId, retireLe: null },
      select: { tag: { select: { nom: true } } },
    });
    bienvenue = acces ? ((await offreDuTag(tagId)) ?? acces.tag.nom) : undefined;
  }

  // Un achat dont l'accès est bien en base : le lien dure 24 heures (DUREE_LIEN_ACHAT), les autres 15 minutes.
  const duree = jeton && bienvenue && metadata?.achat === true ? await allongerLien(jeton) : DUREE_LIEN;
  const prenom = user.name.split(" ")[0] || undefined;
  await envoyerEmail({ a: email, ...emailLienConnexion({ url: lienProtege(url), prenom, bienvenue, merci, duree, google: googleDe() !== null }) });
}

// Demande de changement d'adresse en cours (« Mon compte », app/(eleve)/compte/actions.ts) : le rappel de Better-Auth y
// dépose l'e-mail au lieu de l'envoyer, et l'action l'envoie elle-même. Better-Auth avale les erreurs de ce rappel :
// sans cela, l'élève lirait « Lien envoyé » alors que Resend l'a refusé.
type MessageEmail = Parameters<typeof envoyerEmail>[0];
export const demandeAdresse = new AsyncLocalStorage<{ message?: MessageEmail }>();

// Une instance Better-Auth par organisme : sa base (l'adaptateur est lié à un client Prisma), son adresse, ses hôtes de
// confiance et son secret. Cookies sans domaine : propres à chaque hôte.
const creerAuth = (org: Organisme) => {
  const google = googleDe(org);
  return betterAuth({
    baseURL: org.urlApp,
    trustedOrigins: org.hotes.map(urlDe),
    secret: secretOrganisme(org),
    database: prismaAdapter(clientPrisma(org), { provider: "postgresql" }),
    // Nom, adresse et suppression passent par les actions de « Mon compte » (app/(eleve)/compte/actions.ts), jamais par ces
    // routes : le nom y est validé (pas celui de l'équipe), l'ancienne adresse est prévenue d'un changement, et la
    // suppression attend la résiliation d'un abonnement. L'envoi libre d'un e-mail de vérification est fermé aussi.
    // Un compte Google ne se relie qu'en se connectant avec (ci-dessous), jamais depuis une session ouverte.
    disabledPaths: ["/update-user", "/change-email", "/delete-user", "/send-verification-email", "/link-social", "/unlink-account"],
    // Connexion avec Google, en plus du lien par e-mail, seulement si l'organisme a son client OAuth
    // (lib/organisme/google.ts) : réservée aux comptes qui existent déjà (un compte naît d'un accès, jamais d'une
    // inscription libre ; une adresse Google inconnue revient sur /connexion avec « signup_disabled »).
    // Le compte Google se relie au compte de la même adresse à la première connexion, seulement si Google dit l'adresse
    // vérifiée (Google n'est pas dans `trustedProviders`, qui lèverait ce contrôle) ; l'élève invité qui n'a jamais ouvert
    // son lien (adresse pas encore vérifiée ici) peut entrer ainsi : pas de mot de passe ni d'inscription libre, donc
    // personne n'a pu créer ce compte à sa place pour le garder.
    ...(google
      ? {
          socialProviders: {
            google: {
              clientId: google.clientId,
              clientSecret: google.clientSecret,
              disableSignUp: true,
              // Connexion par jeton d'identité Google envoyé tel quel (`idToken`) : le formulaire ne s'en sert pas, et un
              // jeton volé (valable une heure) ouvrirait une session sans passer par l'écran de Google. Seul le parcours
              // par redirection reste ouvert (la route répond 404 à un `idToken`).
              disableIdTokenSignIn: true,
              // Toujours le choix du compte : beaucoup d'élèves ont une adresse perso et une adresse pro chez Google
              prompt: "select_account" as const,
            },
          },
          // Les jetons de Google ne servent plus après la connexion (aucun appel à Google ensuite) : jamais rafraîchis en
          // base à chaque connexion, et effacés à la création du compte relié (ci-dessous).
          account: { updateAccountOnSignIn: false, accountLinking: { enabled: true, requireLocalEmailVerified: false, updateUserInfoOnLink: false } },
          // Trace dans le journal de l'élève : première connexion avec Google (compte relié)
          databaseHooks: {
            account: {
              create: {
                before: async (compte: { providerId: string }) =>
                  compte.providerId === "google"
                    ? { data: { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null, scope: null } }
                    : undefined,
                after: async (compte: { userId: string; providerId: string }) => {
                  if (compte.providerId !== "google") return;
                  await clientPrisma(org)
                    .activite.create({ data: { userId: compte.userId, type: "compte.google_relie" } })
                    .catch((erreur) => console.error(`[compte] liaison Google non journalisée (${compte.userId})`, erreur));
                },
              },
            },
          },
          // Connexion par jeton d'identité Google envoyé tel quel (`idToken`) : le formulaire ne s'en sert pas, et un jeton
          // volé (valable une heure) ouvrirait une session sans passer par l'écran de Google. Seul le parcours par
          // redirection reste ouvert.
          hooks: {
            before: createAuthMiddleware(async (ctx) => {
              if (ctx.path === "/sign-in/social" && (ctx.body as { idToken?: unknown } | undefined)?.idToken)
                throw new APIError("BAD_REQUEST", { message: "idToken refusé" });
            }),
          },
        }
      : {}),
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "ELEVE" },
      },
      // La nouvelle adresse ne remplace l'ancienne qu'au clic sur le lien qui lui est envoyé (valable 1 h).
      changeEmail: { enabled: true },
    },
    // Seul usage : la confirmation d'une nouvelle adresse (`user` porte déjà la nouvelle adresse). Les comptes naissent
    // vérifiés par le lien de connexion, aucun autre e-mail de vérification ne part.
    emailVerification: {
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        const prenom = user.name.split(" ")[0] || undefined;
        const message = { a: user.email, ...emailNouvelleAdresse({ prenom, url: lienProtege(url, "/connexion/adresse"), adresse: user.email }) };
        const demande = demandeAdresse.getStore();
        if (demande) {
          demande.message = message;
          return;
        }
        await envoyerEmail(message);
      },
      // Trace dans le journal de l'élève (fiche élève de l'administration)
      afterEmailVerification: async (user) => {
        await prisma.activite
          .create({ data: { userId: user.id, type: "compte.adresse_changee", details: { adresse: user.email } } })
          .catch((erreur) => console.error(`[compte] changement d'adresse non journalisé (${user.id})`, erreur));
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 60,
      updateAge: 60 * 60 * 24,
    },
    // Compteurs en base : en serverless, un compteur en mémoire est propre à chaque instance.
    rateLimit: {
      storage: "database",
      customRules: { "/sign-in/magic-link": { window: 60, max: 3 } },
    },
    plugins: [
      magicLink({
        // Un compte naît d'un accès (API, import Circle, admin), jamais d'une inscription libre.
        disableSignUp: true,
        expiresIn: DUREE_LIEN.secondes,
        sendMagicLink: async ({ email, url, token, metadata }, ctx) => {
          // Appel public (formulaire) : l'envoi part après la réponse, pour qu'un e-mail connu
          // ne se distingue pas d'un inconnu par le temps de réponse.
          if (ctx?.request) {
            after(() => envoyerLienMagique(email, url, metadata).catch((erreur) => console.error("[auth] lien non envoyé", erreur)));
            return;
          }
          // Appel serveur (API d'accès) : on attend, pour savoir si l'e-mail de bienvenue est parti.
          await envoyerLienMagique(email, url, metadata, token);
        },
      }),
      nextCookies(),
    ],
  });
};

type Auth = ReturnType<typeof creerAuth>;
const g = globalThis as unknown as { __authOrganismes?: Map<string, { auth: Auth; source: string; client: PrismaClient }> };
const instances = (g.__authOrganismes ??= new Map());

// Instance refaite quand la base, l'adresse ou le client Google de l'organisme changent au registre, ou quand son client
// Prisma a été fermé puis recréé (lib/organisme/clients.ts) : elle garderait sinon l'ancien, déconnecté
export function authDe(org: Organisme): Auth {
  const google = googleDe(org);
  const source = JSON.stringify([org.urlBase, org.urlApp, google?.clientId, google?.clientSecret]);
  const deja = instances.get(org.id);
  const client = clientPrisma(org);
  if (deja?.source === source && deja.client === client) return deja.auth;
  const instance = creerAuth(org);
  instances.set(org.id, { auth: instance, source, client });
  return instance;
}

// Better-Auth de l'organisme qui sert le code en cours ; mêmes usages qu'avant (auth.api.getSession…)
export const auth = new Proxy({} as Auth, {
  get(_, propriete) {
    const instance = authDe(organismeCourant());
    const valeur = Reflect.get(instance, propriete, instance);
    return typeof valeur === "function" ? valeur.bind(instance) : valeur;
  },
  has: (_, propriete) => propriete in authDe(organismeCourant()),
});

export type Session = Auth["$Infer"]["Session"];
