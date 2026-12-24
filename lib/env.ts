import "server-only";
import { z } from "zod";

// Plante au démarrage s'il manque une variable : mieux qu'une erreur au premier appel.
const estProduction = process.env.NODE_ENV === "production";
// Obligatoire en production, facultatif en développement.
const enProduction = <T extends z.ZodType>(schema: T) => (estProduction ? schema : schema.optional());
// Nombre entier écrit en texte (« 300 »), facultatif
const entierPositif = z.coerce.number().int().min(1).max(100_000).optional();
// « 1 », « true », « oui » ou « 0 », « false », « non » (lu par lib/marque-base.ts)
const interrupteur = z.enum(["1", "0", "true", "false", "oui", "non"]).optional();
const cheminOuHttps = z.union([z.string().regex(/^\/[^/\s][^\s]*$/, "Chemin dans public/, par exemple /logo.svg"), z.url({ protocol: /^https$/ })]);

const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  AUTOMATION_API_KEY: z.string().min(32),
  // Webhook Stripe : sans secret ni produit du Lab, il répond 503. La clé restreinte sert à retrouver l'e-mail d'un
  // abonnement Lab encore relié à aucun accès (lecture des clients) et à vendre les tags depuis l'admin (écriture des
  // produits, prix et liens de paiement, lib/offres.ts) ; sans elle, la vente est indisponible.
  STRIPE_SECRET_KEY: z
    .string()
    .regex(/^(sk|rk)_/)
    .optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  STRIPE_LAB_PRODUCT_ID: z.string().startsWith("prod_").optional(),
  // Plusieurs organismes : clé de la plateforme Stripe Connect (comptes des organismes reliés depuis /admin/reglages)
  // et secret du webhook Connect (/api/webhooks/stripe-connect)
  STRIPE_PLATEFORME_SECRET_KEY: z
    .string()
    .regex(/^(sk|rk)_/)
    .optional(),
  STRIPE_CONNECT_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  // Creem : avec une clé, les formules ajoutées aux offres se vendent par Creem (lib/creem.ts) au lieu de Stripe. Une
  // clé « creem_test_ » parle au mode test (test-api.creem.io). Le secret signe les événements reçus sur
  // /api/webhooks/creem (Développeurs, Webhooks, dans Creem).
  CREEM_API_KEY: z.string().startsWith("creem_").optional(),
  CREEM_WEBHOOK_SECRET: z.string().min(16).optional(),
  // Mode test de Creem, à côté du mode réel : une offre marquée « de test » (Offre.creemTest) vend par cette clé, sur
  // test-api.creem.io ; le webhook de test signe avec ce secret.
  CREEM_API_KEY_TEST: z.string().startsWith("creem_test_").optional(),
  CREEM_WEBHOOK_SECRET_TEST: z.string().min(16).optional(),
  // Vitrine publique de la boutique Creem, facultative : quand elle est réglée, l'achat d'une formule Creem y mène
  // (lib/creem.ts, vitrineCreem). Sans elle, la plateforme crée la session de paiement.
  CREEM_VITRINE_URL: z.url({ protocol: /^https$/ }).optional(),
  // DataFast (2026-12-05) : revenus des ventes Creem déclarés à DataFast (lib/datafast.ts), une clé d'API par site
  // (« dfid_a=df_x,dfid_b=df_y »). Sans valeur, rien n'est envoyé.
  DATAFAST_CLES: z
    .string()
    .regex(/^\s*dfid_[\w-]+\s*=\s*df_[\w-]+\s*(,\s*dfid_[\w-]+\s*=\s*df_[\w-]+\s*)*$/)
    .optional(),
  // Cloudflare R2 (vidéos et fichiers), obligatoire en production. R2_PREFIXE isole le développement (« dev/ »).
  R2_ENDPOINT: enProduction(z.url()),
  R2_ACCESS_KEY_ID: enProduction(z.string().min(16)),
  R2_SECRET_ACCESS_KEY: enProduction(z.string().min(32)),
  R2_BUCKET: enProduction(z.string().min(3)),
  R2_PREFIXE: z.string().optional(),
  // Vimeo (portées private et video_files) : sans jeton, les vidéos se lisent depuis R2
  VIMEO_TOKEN: z.string().min(20).optional(),
  // Facultatifs en développement : sans clé, les e-mails s'écrivent dans la console
  RESEND_API_KEY: enProduction(z.string().startsWith("re_")),
  EMAIL_FROM: enProduction(z.string().min(3)),
  // Plafonds d'e-mails par jour UTC (lib/quota-email.ts) : facultatifs (60), dont rappels de lives (40), relances
  // d'invitations (20). Une offre Resend payante permet de les monter.
  EMAIL_FACULTATIFS_PAR_JOUR: entierPositif,
  EMAIL_RAPPELS_PAR_JOUR: entierPositif,
  EMAIL_RELANCES_PAR_JOUR: entierPositif,
  // Plusieurs organismes sur un même serveur : connexions Postgres ouvertes au plus, toutes bases réunies (40,
  // lib/organisme/connexions.ts), et organismes gardés prêts en mémoire (100, environ 10 Mo chacun, lib/organisme/clients.ts)
  ORGANISMES_CONNEXIONS_MAX: entierPositif,
  ORGANISMES_EN_MEMOIRE: entierPositif,
  // Marque blanche (lib/marque.ts), toutes facultatives : sans elles, la marque est Lunedy. Les valeurs sont lues
  // aussi pendant la construction (pages prérendues, next.config.ts) : en changer demande un nouveau déploiement.
  MARQUE_NOM: z.string().min(1).max(60).optional(),
  MARQUE_NOM_COURT: z.string().min(1).max(30).optional(),
  MARQUE_DESCRIPTION: z.string().min(1).max(200).optional(),
  // Chemin dans public/ (« /logo.svg ») ou adresse https
  MARQUE_LOGO_URL: cheminOuHttps.optional(),
  // Dossier de public/ qui contient icone-192.png, icone-512.png et icone-masquable-512.png (« /marque/icones »)
  MARQUE_ICONES_DIR: z
    .string()
    .regex(/^\/[\w\-/]*[\w-]$/, "Chemin dans public/, par exemple /marque/icones")
    .optional(),
  MARQUE_ACCENT: z
    .string()
    .regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i, "Couleur hexadécimale, par exemple #2f6fed")
    .optional(),
  MARQUE_SITE_URL: z.url({ protocol: /^https$/ }).optional(),
  MARQUE_CONTACT: z.email().optional(),
  MARQUE_HEBERGEUR: z.string().min(3).max(300).optional(),
  MARQUE_CGV_URL: z.url({ protocol: /^https$/ }).optional(),
  MARQUE_CONFIDENTIALITE_URL: z.url({ protocol: /^https$/ }).optional(),
  STRIPE_PORTAIL_URL: z.url({ protocol: /^https$/ }).optional(),
  // Fonctions facultatives, coupées par défaut
  FONCTION_LAB: interrupteur,
  FONCTION_CIRCLE: interrupteur,
  // Connexion avec Google de l'organisme unique : sans les deux, le bouton n'apparaît pas et la route est fermée ; la
  // connexion par lien reste seule. Un organisme du registre range son client dans ses services
  // (lib/organisme/google.ts).
  GOOGLE_CLIENT_ID: z.string().endsWith(".apps.googleusercontent.com").optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(20).optional(),
  // Chat des élèves (Chatwoot auto-hébergé, 2026-12-21, lib/chat.ts) : adresse de Chatwoot, jeton du site et clé de
  // vérification d'identité (HMAC) de la boîte « Site web ». Les trois ensemble, sinon la bulle n'apparaît pas.
  CHATWOOT_URL: z.url({ protocol: /^https$/ }).optional(),
  CHATWOOT_WEBSITE_TOKEN: z.string().min(10).optional(),
  CHATWOOT_HMAC_TOKEN: z.string().min(10).optional(),
  // Clé de l'assistant du chat (agent n8n) pour /api/v1/assistant : lecture seule des formations d'un élève, distincte
  // d'AUTOMATION_API_KEY (qui ouvre des accès). Sans elle, ces routes refusent tout appel.
  ASSISTANT_API_KEY: z.string().min(32).optional(),
  // Essais seulement : fausse API de facturation (lib/facturation/), sur la machine et nulle part ailleurs, car les clés
  // des organismes y partiraient
  FACTURATION_API_ESSAI: z
    .string()
    .regex(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/, "Adresse locale seulement, par exemple http://127.0.0.1:3212")
    .optional(),
  // Essais seulement : jeton du bac à sable de Qonto (https://developers.qonto.com). Réglé, Qonto ne parle qu'à ce bac à sable.
  QONTO_BAC_A_SABLE: z.string().min(1).optional(),
});

// Plusieurs organismes : la base, l'adresse, la clé de l'API d'accès et l'envoi d'e-mails sont ceux de chaque
// organisme, au registre ; le registre et sa clé de chiffrement deviennent obligatoires. Ces variables, facultatives
// ici, ne sont lues que par l'organisme unique (lib/organisme/contexte.ts, lib/email.ts, app/api/v1/acces) : le type
// reste celui de l'installation unique.
const schemaMulti = envSchema.extend({
  DATABASE_URL: z.url().optional(),
  BETTER_AUTH_URL: z.url().optional(),
  AUTOMATION_API_KEY: z.string().min(32).optional(),
  RESEND_API_KEY: z.string().startsWith("re_").optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  REGISTRE_DATABASE_URL: z.url(),
  REGISTRE_CLE_CHIFFREMENT: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "32 octets en base64"),
});
const schema = process.env.REGISTRE_DATABASE_URL?.trim() ? schemaMulti : envSchema;

const brut = Object.fromEntries(Object.keys(schema.shape).map((cle) => [cle, process.env[cle]?.trim() || undefined]));

type Env = z.infer<typeof envSchema>;

// La construction de l'image (next build) n'a pas les secrets de production : la vérification se fait au démarrage.
export const env: Env = process.env.SKIP_ENV_VALIDATION === "1" ? (brut as unknown as Env) : (schema.parse(brut) as Env);

// Connexion avec Google de l'organisme unique : seulement quand l'identifiant et le secret du client OAuth sont tous deux
// réglés. Un seul des deux : erreur au démarrage, plutôt qu'un bouton qui disparaît sans rien dire.
if (process.env.SKIP_ENV_VALIDATION !== "1" && Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET))
  throw new Error("GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET vont ensemble : réglez les deux, ou aucun");
export const googleActif = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
