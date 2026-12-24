import "server-only";
import { createHash } from "node:crypto";
import { emailAlerteAutomatisation, emailAutomatisation } from "@/emails/automatisation";
import type { Prisma } from "@/generated/prisma/client";
import type { DeclencheurAutomatisation } from "@/generated/prisma/enums";
import { entetesDesabonnement, lienDesabonnement } from "@/lib/compte";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import {
  ACTIVITE_ALERTE_AUTOMATISATION,
  ACTIVITE_EMAIL_AUTOMATISATION,
  facultatifsParJour,
  facultatifsDuJour,
  libererEmailAutomatisation,
} from "@/lib/quota-email";
import { lireReglagesEnBase, reglagesParDefaut } from "@/lib/reglages";
import { LIBELLE_DECLENCHEUR, lireConfig } from "@/lib/validations/automatisations";
import { appelerUrl, type ReponseWebhook } from "@/lib/webhook-automatisation";
import { urlApp } from "@/lib/organisme/contexte";
import { idOrganisme } from "@/lib/organisme/contexte";

// Actions « libres » des workflows (extension du 2026-11-01), appelées par le moteur (lib/automatisations.ts) pour une
// étape d'une exécution : e-mail écrit par l'équipe au membre, alerte à l'adresse de contact (regroupée), appel d'une URL.
// Réglages lus sur l'étape (EtapeAutomatisation). Sans import du moteur (pas de boucle d'imports).

// Erreur qu'un nouvel essai ne corrigera pas (configuration de l'automatisation, adresse refusée, refus définitif de
// Resend, réponse 4xx d'une URL) : l'automatisation abandonne au premier essai. Toute autre erreur est temporaire et
// suit le calendrier des nouveaux essais (lib/automatisations.ts).
export class ErreurDefinitive extends Error {}

// E-mail retenu par le quota du jour : l'événement attend `reprise` (le prochain minuit UTC, quand le quota repart) sans
// compter d'essai, comme les messages de fin (lib/fin.ts).
export class ReportQuota extends Error {
  constructor(public reprise: Date) {
    super("Quota du jour des e-mails facultatifs atteint.");
  }
}

export function prochainMinuitUtc(maintenant = new Date()) {
  const d = new Date(maintenant);
  d.setUTCHours(24, 0, 0, 0);
  return d;
}

const adresse = (chemin: string) => new URL(chemin, urlApp()).toString();
// « 1 nov. à 14:32 », heure de Paris
function quandParis(instant: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day} ${p.month} à ${p.hour}:${p.minute}`;
}
const prenomDe = (nom: string) => nom.split(" ")[0] || undefined;

// ---------- Envoyer un e-mail au membre ----------

// Issue d'un e-mail d'automatisation : parti, ou sauté (et il ne partira pas) : coupé par le membre (préférence),
// adresse sans envoi (.invalid), opération silencieuse (masse, don manuel, API sans e-mail). Retenu par le quota : lève
// ReportQuota (l'événement attend minuit UTC).
export type IssueEmail = "envoye" | "coupe" | "invalide" | "silencieux";

// Réservation dans les e-mails facultatifs du jour, propre à l'exécution et à l'étape : un nouvel essai réutilise
// la sienne (rien n'est compté deux fois), et Resend écarte un second envoi par la clé d'idempotence. Rend null si le
// plafond est atteint.
async function reserver(userId: string, cle: string, details: Prisma.InputJsonObject) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    const deja = await tx.activite.findFirst({
      where: { userId, type: ACTIVITE_EMAIL_AUTOMATISATION, details: { path: ["cle"], equals: cle } },
      select: { id: true },
    });
    if (deja) return deja.id;
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
    return (await tx.activite.create({ data: { userId, type: ACTIVITE_EMAIL_AUTOMATISATION, details: { ...details, cle } }, select: { id: true } })).id;
  });
}

// Lève ErreurDefinitive (e-mail sans objet ni message, refus définitif de Resend), ReportQuota (quota du jour atteint), ou
// une erreur temporaire (Resend indisponible, débit, quota de Resend) : la réservation est alors libérée.
export async function envoyerEmailAutomatisation({
  automatisationId,
  etape,
  executionId,
  userId,
  silencieux,
}: {
  automatisationId: string;
  etape: { id: string; emailObjet: string | null | undefined; emailMessage: string | null | undefined };
  executionId: string;
  userId: string;
  silencieux: boolean;
}): Promise<IssueEmail> {
  if (!etape.emailObjet || !etape.emailMessage) throw new ErreurDefinitive("L’e-mail n’a ni objet ni message : complétez l’étape.");
  if (silencieux) return "silencieux";
  const membre = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true, emailsAutomatisations: true } });
  if (!membre) return "invalide";
  if (!membre.emailsAutomatisations) return "coupe";
  if (adresseSansEnvoi(membre.email)) return "invalide";
  const cle = `${executionId}:${etape.id}`;
  const reservation = await reserver(userId, cle, { automatisationId, etapeId: etape.id, genre: "message" });
  if (!reservation) throw new ReportQuota(prochainMinuitUtc());
  const message = emailAutomatisation({
    objet: etape.emailObjet,
    message: etape.emailMessage,
    prenom: prenomDe(membre.name),
    desabonnement: lienDesabonnement(userId, "automatisations"),
  });
  try {
    await envoyerEmail({ a: membre.email, ...message, entetes: entetesDesabonnement(userId, "automatisations"), cleIdempotence: `auto/${cle}` });
  } catch (erreur) {
    await libererEmailAutomatisation(reservation);
    if (erreur instanceof ErreurEnvoi && !erreur.temporaire) throw new ErreurDefinitive(erreur.message);
    throw erreur;
  }
  return "envoye";
}

// Aperçu dans la fenêtre de l'automatisation : le rendu réel, avec le prénom « Camille » et un lien de désabonnement
// factice.
export function apercuEmailAutomatisation(objet: string, message: string) {
  return emailAutomatisation({
    objet: objet || "Objet de l’e-mail",
    message: message || "Votre message apparaîtra ici.",
    prenom: "Camille",
    desabonnement: adresse("/connexion/desabonnement"),
  });
}

// ---------- M'envoyer une alerte ----------

// Met l'alerte en file (une par événement, workflow et étape) : le tour l'envoie, regroupée.
export async function mettreEnFileAlerte(entree: {
  automatisationId: string;
  etapeId: string;
  evenementId: string;
  userId: string;
  declencheur: DeclencheurAutomatisation;
  source: string;
}) {
  await prisma.alerteAutomatisation.createMany({ data: [entree], skipDuplicates: true });
}

const MEMBRES_PAR_ALERTE = 50;
// Après un refus temporaire de Resend, les alertes attendent ce délai avant le nouvel essai
const ATTENTE_APRES_REFUS_MS = 5 * 60_000;
// Avertissement « quota atteint » au journal du serveur : une fois par jour UTC, pas à chaque tour
// par organisme (clé : son identifiant)
const quotaSignaleLe = new Map<string, string>();

// La réservation d'une alerte compte dans les e-mails facultatifs du jour sans s'écrire sur la fiche d'un membre : elle
// est rattachée au premier compte administrateur (activité d'un type à part, jamais affichée).
async function compteDeReservation() {
  return (await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } }))?.id ?? null;
}

// Alertes en attente, un e-mail par automatisation (jamais plus d'un par tour d'une minute), à l'adresse de contact des
// réglages, compté dans les facultatifs du jour. Au-delà du plafond, ou si Resend refuse, les alertes restent en file
// avec leur raison (`attente`, montrée sur la ligne de l'automatisation) et partent regroupées au tour suivant. Le lot
// (empreinte des alertes portées) sert de clé d'idempotence à Resend et de lien vers la liste de ses membres. L'envoi
// réussi est noté sur la fiche de chaque membre (« automatisation.alerte_envoyee »). Un refus temporaire de Resend
// (« refus ») attend 5 min avant le nouvel essai ; un refus définitif (adresse de contact refusée, configuration) abandonne
// ces alertes (« abandon », dit sur la ligne de l'automatisation et au journal) au lieu de réessayer chaque minute. Rend
// le nombre d'e-mails partis.
export async function envoyerAlertesEnAttente() {
  const maintenantFile = Date.now();
  const aEnvoyer: Prisma.AlerteAutomatisationWhereInput = {
    envoyeeLe: null,
    OR: [{ attente: null }, { attente: "quota" }, { attente: "refus", tentativeLe: { lt: new Date(maintenantFile - ATTENTE_APRES_REFUS_MS) } }],
  };
  const enFile = await prisma.alerteAutomatisation.groupBy({ by: ["automatisationId", "etapeId"], where: aEnvoyer, _count: { _all: true } });
  if (!enFile.length) return 0;
  const reservataire = await compteDeReservation();
  let envoyes = 0;
  for (const groupe of enFile) {
    const auto = await prisma.automatisation.findUnique({ where: { id: groupe.automatisationId }, select: { id: true, nom: true, declencheur: true } });
    if (!auto) continue;
    // Message de l'étape (supprimée depuis : l'alerte part sans message)
    const etape = groupe.etapeId ? await prisma.etapeAutomatisation.findUnique({ where: { id: groupe.etapeId }, select: { config: true } }) : null;
    const alerteMessage = etape ? lireConfig(etape.config).alerteMessage || null : null;
    const alertes = await prisma.alerteAutomatisation.findMany({
      where: { ...aEnvoyer, automatisationId: auto.id, etapeId: groupe.etapeId },
      orderBy: { createdAt: "asc" },
      select: { id: true, createdAt: true, source: true, user: { select: { id: true, name: true, email: true } } },
    });
    if (!alertes.length) continue;
    const ids = alertes.map((a) => a.id);
    const lot = createHash("sha256").update(ids.toSorted().join(",")).digest("hex").slice(0, 24);
    const maintenant = new Date();
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
      if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
      await tx.alerteAutomatisation.updateMany({ where: { id: { in: ids } }, data: { lot, tentativeLe: maintenant } });
      if (!reservataire) return "sans-compte";
      return (
        await tx.activite.create({
          data: { userId: reservataire, type: ACTIVITE_ALERTE_AUTOMATISATION, details: { automatisationId: auto.id, lot, membres: ids.length } },
          select: { id: true },
        })
      ).id;
    });
    if (!reservation) {
      await prisma.alerteAutomatisation.updateMany({ where: { id: { in: ids } }, data: { attente: "quota", tentativeLe: maintenant } });
      const jour = maintenant.toISOString().slice(0, 10);
      if (quotaSignaleLe.get(idOrganisme()) !== jour) {
        quotaSignaleLe.set(idOrganisme(), jour);
        console.warn(`[automatisations] alertes retenues : quota du jour des e-mails atteint (elles partiront regroupées au premier tour où il le permet)`);
      }
      continue;
    }
    const libelle = auto.declencheur ? LIBELLE_DECLENCHEUR[auto.declencheur] : "Automatisation";
    const nomAuto = auto.nom ?? `${libelle} ${alertes[0]!.source}`;
    const autres = Math.max(0, alertes.length - MEMBRES_PAR_ALERTE);
    const message = emailAlerteAutomatisation({
      automatisation: nomAuto,
      declencheur: `${libelle} (${alertes[0]!.source})`,
      message: alerteMessage,
      membres: alertes.slice(0, MEMBRES_PAR_ALERTE).map((a) => ({
        nom: a.user.name,
        email: a.user.email,
        fiche: adresse(`/admin/eleves/${a.user.id}`),
        quand: quandParis(a.createdAt),
      })),
      autres,
      liste: adresse(`/admin/eleves?concerne=alerte:${lot}`),
    });
    // Envoi, puis marquage, chacun à part : un envoi réussi garde sa réservation même si le marquage échoue (le tour
    // suivant renverrait le même lot, que Resend écarte par la clé d'idempotence).
    try {
      const { contact } = await lireReglagesEnBase().catch(() => reglagesParDefaut());
      await envoyerEmail({ a: contact, ...message, cleIdempotence: `auto-alerte/${lot}` });
    } catch (erreur) {
      if (reservation !== "sans-compte") await libererEmailAutomatisation(reservation);
      const definitive = erreur instanceof ErreurEnvoi && !erreur.temporaire;
      await prisma.alerteAutomatisation
        .updateMany({ where: { id: { in: ids } }, data: { attente: definitive ? "abandon" : "refus", tentativeLe: maintenant } })
        .catch((e: unknown) => console.error("[automatisations] raison d'attente des alertes non notée", auto.id, e));
      console.error(
        definitive
          ? `[automatisations] alertes de ${auto.id} abandonnées : Resend refuse l'envoi (adresse de contact des réglages à vérifier)`
          : `[automatisations] alerte de ${auto.id} non envoyée, nouvel essai dans 5 min`,
        erreur,
      );
      continue;
    }
    envoyes += 1;
    try {
      const envoyeeLe = new Date();
      await prisma.$transaction([
        prisma.alerteAutomatisation.updateMany({ where: { id: { in: ids } }, data: { envoyeeLe, attente: null } }),
        prisma.activite.createMany({
          data: alertes.map((a) => ({
            userId: a.user.id,
            type: "automatisation.alerte_envoyee",
            details: { automatisationId: auto.id, etapeId: groupe.etapeId, nom: auto.nom, declencheur: auto.declencheur, source: a.source, lot },
          })),
        }),
      ]);
    } catch (erreur) {
      console.error(`[automatisations] alerte de ${auto.id} envoyée mais non marquée (lot ${lot})`, erreur);
    }
  }
  return envoyes;
}

// ---------- Appeler une URL ----------

export type AppelWebhook = {
  automatisation: { id: string; nom: string | null };
  etape: { id: string; webhookUrl: string | null | undefined; webhookSecret: string | null };
  // `etapeId` et `executionId` : étape et exécution d'un workflow (absents pour « Envoyer un essai »)
  evenement: { id: string; type: DeclencheurAutomatisation; essai?: boolean; etapeId?: string; executionId?: string };
  membre: { id: string; email: string; nom: string };
  source: { type: string; id: string | null; nom: string };
  donnees: Prisma.JsonValue;
};

// Appelle l'URL et garde la réponse sur l'étape : la dernière vraie réponse (`webhookDernier*`), ou celle du dernier
// essai à part (`webhookEssai*`, « Envoyer un essai »). Ne lève pas.
export async function appelerWebhookAutomatisation({ automatisation, etape, evenement, membre, source, donnees }: AppelWebhook): Promise<ReponseWebhook> {
  const reponse: ReponseWebhook =
    !etape.webhookUrl || !etape.webhookSecret
      ? { ok: false, definitive: true, code: null, dureeMs: 0, erreur: "Adresse ou secret manquant : complétez l’étape." }
      : await appelerUrl(
          etape.webhookUrl,
          {
            evenement: { id: evenement.id, type: evenement.type, libelle: LIBELLE_DECLENCHEUR[evenement.type], ...(evenement.essai ? { essai: true } : {}) },
            automatisation: { id: automatisation.id, nom: automatisation.nom },
            etape: { id: etape.id },
            ...(evenement.executionId ? { execution: { id: evenement.executionId } } : {}),
            membre,
            source,
            donnees: donnees ?? {},
            date: new Date().toISOString(),
          },
          etape.webhookSecret,
          // Identifiant de dédoublonnage : l'événement et l'étape (un workflow peut appeler plusieurs URL pour un même événement)
          { evenementId: evenement.etapeId ? `${evenement.id}:${evenement.etapeId}` : evenement.id },
        );
  const le = new Date();
  await prisma.etapeAutomatisation
    .update({
      where: { id: etape.id },
      data: evenement.essai
        ? { webhookEssaiCode: reponse.code, webhookEssaiDureeMs: reponse.dureeMs, webhookEssaiLe: le, webhookEssaiErreur: reponse.erreur }
        : { webhookDernierCode: reponse.code, webhookDerniereDureeMs: reponse.dureeMs, webhookDernierAppelLe: le, webhookDerniereErreur: reponse.erreur },
    })
    .catch((e: unknown) => console.error("[automatisations] réponse du webhook non notée", etape.id, e));
  return reponse;
}
