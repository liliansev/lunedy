import "server-only";
import { Resend } from "resend";
import { echapper, JETON_CONTACT } from "@/emails/enveloppe";
import { emailEssaiExpediteur } from "@/emails/essai-expediteur";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";
import { lireReglagesEnBase, type ReglagesSite, reglagesParDefaut } from "@/lib/reglages";

// `entetes` : en-têtes ajoutés au message (désabonnement en un clic des notifications) ; `cleIdempotence` : clé passée
// à Resend (en-tête Idempotency-Key, gardée 24 h) pour qu'un nouvel essai d'un e-mail déjà parti ne reparte pas.
// `repondreA` : adresse de réponse (Reply-To) ; sans elle, l'adresse de contact des réglages.
type Message = {
  a: string;
  sujet: string;
  html: string;
  texte: string;
  entetes?: Record<string, string>;
  cleIdempotence?: string;
  repondreA?: string;
};
type Expediteur = NonNullable<ReglagesSite["expediteur"]>;
type Corps = { to: string; subject: string; html: string; text: string; headers?: Record<string, string>; replyTo?: string };

// Envoi de l'organisme courant : RESEND_API_KEY et EMAIL_FROM pour l'organisme unique ; pour un organisme du registre,
// la clé et l'expéditeur qu'il a branchés (services.resend), jamais ceux de l'installation.
const resendUnique = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
const g = globalThis as unknown as { __resendOrganismes?: Map<string, { cle: string; client: Resend }> };
const clients = (g.__resendOrganismes ??= new Map());

export function envoiOrganisme(): { resend: Resend | null; emailFrom: string | undefined } {
  const org = organismeCourant();
  if (org.unique) return { resend: resendUnique, emailFrom: env.EMAIL_FROM };
  const branche = org.services.resend;
  if (!branche) return { resend: null, emailFrom: undefined };
  let garde = clients.get(org.id);
  if (garde?.cle !== branche.cle) clients.set(org.id, (garde = { cle: branche.cle, client: new Resend(branche.cle) }));
  return { resend: garde.client, emailFrom: branche.expediteur };
}

// Faux en développement sans clé : les e-mails s'écrivent alors dans la console du serveur.
export const envoiConfigure = () => envoiOrganisme().resend !== null;

// Codes d'erreur de Resend (RESEND_ERROR_CODE_KEY de node_modules/resend) qui passent d'eux-mêmes : quota du jour ou
// du mois, limite de débit, même clé d'idempotence en cours, panne de Resend. `application_error` sans statut, c'est
// le réseau (Resend injoignable) ; un statut 5xx ou 429, une panne ou une limite.
const CODES_TEMPORAIRES = new Set([
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "rate_limit_exceeded",
  "concurrent_idempotent_requests",
  "internal_server_error",
]);
// Expéditeur refusé (domaine non validé, nom mal formé) : un expéditeur réglé dans /admin/reglages est alors remplacé
// par l'expéditeur de l'installation (EMAIL_FROM, ou celui branché par l'organisme), une fois, pour que les liens de connexion ne s'arrêtent jamais à cause d'un réglage.
const CODES_EXPEDITEUR = new Set(["validation_error", "invalid_from_address"]);

// Erreur d'envoi typée : `code` est le nom de l'erreur de Resend (ou « configuration ») ; `temporaire` dit si un nouvel
// essai plus tard a des chances de passer ; `detail` est le message de Resend, tel quel.
export class ErreurEnvoi extends Error {
  readonly code: string;
  readonly temporaire: boolean;
  readonly detail: string;

  constructor({ code, detail, temporaire, cause }: { code: string; detail: string; temporaire: boolean; cause?: unknown }) {
    super(`Envoi de l'e-mail impossible (${code}) : ${detail}`, cause === undefined ? undefined : { cause });
    this.name = "ErreurEnvoi";
    this.code = code;
    this.temporaire = temporaire;
    this.detail = detail;
  }
}

// Classe une erreur rendue par Resend (`{ error }` de resend.emails.send).
export function classerErreurResend(erreur: { name: string; message: string; statusCode: number | null }): ErreurEnvoi {
  const statut = erreur.statusCode;
  const temporaire =
    CODES_TEMPORAIRES.has(erreur.name) || (erreur.name === "application_error" && statut === null) || (statut !== null && (statut >= 500 || statut === 429));
  return new ErreurEnvoi({ code: erreur.name, detail: erreur.message, temporaire });
}

// « Nom » <adresse> : le nom entre guillemets, `"` et `\` échappés, retours à la ligne retirés (une virgule ou un
// point-virgule dans le nom ne coupe plus l'en-tête en deux adresses).
export function formaterExpediteur({ nom, email }: Expediteur) {
  if (!nom) return email;
  const echappe = nom.replace(/[\r\n]+/g, " ").replace(/["\\]/g, "\\$&");
  return `"${echappe}" <${email}>`;
}

// Domaine de premier niveau .invalid (RFC 2606), adresse seule ou entre chevrons : envoyerEmail ne lui envoie rien. Pour
// les écrans qui annoncent un envoi (« Renvoyer le lien de connexion ») : ne pas dire « envoyé » à une telle adresse.
export const adresseSansEnvoi = (a: string) => /\.invalid>?\s*$/i.test(a);

function remplacerContact<T extends { sujet: string; html: string; texte: string }>(message: T, contact: string): T {
  return {
    ...message,
    sujet: message.sujet.replaceAll(JETON_CONTACT, contact),
    html: message.html.replaceAll(JETON_CONTACT, echapper(contact)),
    texte: message.texte.replaceAll(JETON_CONTACT, contact),
  };
}

// Réglages illisibles (base injoignable) : l'e-mail part quand même, avec le contact et l'expéditeur par défaut.
async function reglagesPourEnvoi(): Promise<ReglagesSite> {
  try {
    return await lireReglagesEnBase();
  } catch (erreur) {
    console.error("[email] réglages illisibles : contact et expéditeur par défaut", erreur);
    return reglagesParDefaut();
  }
}

async function expedier(client: Resend, de: string, corps: Corps, cleIdempotence?: string) {
  let reponse: Awaited<ReturnType<Resend["emails"]["send"]>>;
  try {
    reponse = await client.emails.send({ from: de, ...corps }, cleIdempotence ? { idempotencyKey: cleIdempotence } : undefined);
  } catch (erreur) {
    // Le client de Resend rend ses erreurs sans lever ; une exception ici vient du réseau ou de l'environnement.
    throw new ErreurEnvoi({ code: "application_error", detail: erreur instanceof Error ? erreur.message : String(erreur), temporaire: true, cause: erreur });
  }
  if (reponse.error) throw classerErreurResend(reponse.error);
}

// Expéditeur et adresse de contact viennent des réglages (/admin/reglages), lus sans cache (envois hors requête). Les
// gabarits écrivent JETON_CONTACT (emails/enveloppe.ts), remplacé ici par le contact des réglages.
// Sans clé Resend en développement, le message s'écrit dans la console du serveur ; en production, c'est une erreur.
// Une adresse en .invalid (domaine réservé : comptes d'aperçu de lib/apercu.ts, élèves fictifs des données de
// démonstration) ne reçoit jamais rien : l'envoi est sauté sans erreur et noté dans le journal du serveur.
// Toute réponse de l'élève va à l'adresse de contact des réglages (Reply-To, 2026-12-19) : l'expéditeur peut être une
// adresse sans boîte (formations@…), et la réponse se perdait.
// Lève une ErreurEnvoi quand Resend refuse.
export async function envoyerEmail({ a, sujet, html, texte, entetes, cleIdempotence, repondreA }: Message) {
  if (adresseSansEnvoi(a)) {
    console.info(`[email] adresse en .invalid, rien n’est envoyé : ${a} (« ${sujet} »)`);
    return;
  }
  const reglages = await reglagesPourEnvoi();
  const message = remplacerContact({ sujet, html, texte }, reglages.contact);
  const regle = reglages.expediteur ? formaterExpediteur(reglages.expediteur) : null;
  const { resend, emailFrom } = envoiOrganisme();
  const de = regle ?? emailFrom;
  // Organisme du registre sans envoi branché : jamais la console, il ne peut rien envoyer (ni lien de connexion)
  if (!resend && !organismeCourant().unique) {
    throw new ErreurEnvoi({ code: "configuration", detail: `aucun envoi branché pour cet organisme, e-mail « ${sujet} » non envoyé`, temporaire: false });
  }
  if (!resend || !de) {
    if (process.env.NODE_ENV === "production") {
      const manque = resend ? "EMAIL_FROM (ou un expéditeur réglé)" : "RESEND_API_KEY";
      throw new ErreurEnvoi({ code: "configuration", detail: `${manque} manque en production, e-mail « ${sujet} » non envoyé`, temporaire: false });
    }
    console.info(`[email] De : ${de ?? "(aucun expéditeur)"}\n[email] À : ${a}\n[email] Sujet : ${message.sujet}\n${message.texte}`);
    return;
  }
  const corps: Corps = {
    to: a,
    subject: message.sujet,
    html: message.html,
    text: message.texte,
    headers: entetes,
    replyTo: repondreA ?? reglages.contact,
  };
  try {
    await expedier(resend, de, corps, cleIdempotence);
  } catch (erreur) {
    if (!(regle && emailFrom && erreur instanceof ErreurEnvoi && CODES_EXPEDITEUR.has(erreur.code))) throw erreur;
    // Un essai refusé n'est pas gardé par Resend : la même clé d'idempotence reste utilisable.
    console.error(`[email] expéditeur des réglages refusé par Resend (${regle}, ${erreur.code} : ${erreur.detail}) : nouvel essai avec EMAIL_FROM`);
    await expedier(resend, emailFrom, corps, cleIdempotence);
  }
}

// E-mail d'essai d'un nouvel expéditeur (/admin/reglages), à l'administrateur, avant l'enregistrement : jamais de repli
// sur EMAIL_FROM, c'est cet expéditeur qu'on éprouve. `contact` : l'adresse de contact en cours d'enregistrement.
// Lève une ErreurEnvoi quand Resend refuse ; sans clé Resend, ne fait rien.
export async function envoyerEssaiExpediteur({ a, expediteur, contact }: { a: string; expediteur: Expediteur; contact: string }) {
  const { resend } = envoiOrganisme();
  if (!resend) return;
  const message = remplacerContact(emailEssaiExpediteur(expediteur), contact);
  await expedier(resend, formaterExpediteur(expediteur), { to: a, subject: message.sujet, html: message.html, text: message.texte, replyTo: contact });
}
