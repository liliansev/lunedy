import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";
import { ACTIVITES_EMAILS_JURY } from "@/lib/qualiopi/jury/activites";

// Offre gratuite de Resend : 100 e-mails par jour UTC (remis à zéro à minuit UTC), liens de connexion et invitations
// compris. Les e-mails facultatifs (notifications de commentaires, rappels de lives, changements d'adresse, messages de
// fin de module ou de formation) se partagent 60 envois par jour : il en reste toujours 40 pour se connecter. Plafonds
// réglables par installation (EMAIL_FACULTATIFS_PAR_JOUR, EMAIL_RAPPELS_PAR_JOUR, EMAIL_RELANCES_PAR_JOUR, lib/env.ts)
// pour l'organisme unique, par `services.quotas` pour un organisme du registre : une offre Resend payante les monte.
// Les rappels ne dépassent jamais les facultatifs. Number : sans validation (construction de l'image,
// SKIP_ENV_VALIDATION), la valeur reste un texte.
const plafond = (valeur: number | undefined, defaut: number) => (valeur && Number(valeur) > 0 ? Math.floor(Number(valeur)) : defaut);
const quotasOrganisme = () => {
  const org = organismeCourant();
  return org.unique
    ? { facultatifs: env.EMAIL_FACULTATIFS_PAR_JOUR, rappels: env.EMAIL_RAPPELS_PAR_JOUR, relances: env.EMAIL_RELANCES_PAR_JOUR }
    : (org.services.quotas ?? {});
};
export const facultatifsParJour = () => plafond(quotasOrganisme().facultatifs, 60);
// Dont 40 rappels au plus : au-delà, « Me rappeler » est refusé pour les lives dont le rappel part ce jour-là.
export const rappelsParJour = () => Math.min(plafond(quotasOrganisme().rappels, 40), facultatifsParJour());
// Relances d'invitations depuis la liste des élèves (lib/eleves.ts, relancerInvitations), comptées dans les facultatifs
export const relancesParJour = () => plafond(quotasOrganisme().relances, 20);
// Le rappel part 1 h avant le début du live ; un envoi échoué est retenté toutes les 5 minutes, 5 fois au plus.
export const RAPPEL_AVANT_MS = 60 * 60_000;
export const RAPPEL_ESSAIS = 5;
export const RAPPEL_ECART_ESSAIS_MS = 5 * 60_000;
// Message de fin (lib/fin.ts) : 5 essais au plus, l'envoi qui suit la leçon puis des essais espacés (5 min, 30 min, 2 h,
// 12 h) ; une erreur temporaire de Resend (quota, débit, panne) ne compte pas.
export const FIN_ESSAIS = 5;
export const FIN_ECART_ESSAIS_MS = 5 * 60_000;
// Journal de chaque message de fin parti (`Activite`), qui sert aussi au compte du quota.
export const ACTIVITE_FIN = { module: "fin.module_envoyee", formation: "fin.formation_envoyee" } as const;
// E-mail d'accès d'une automatisation (lib/acces.ts, ouvrirAccesParAutomatisation) : réservé avant l'envoi (activité
// comptée dans les facultatifs du jour), libéré si Resend le refuse.
export const ACTIVITE_EMAIL_AUTOMATISATION = "automatisation.email_envoye";
// Alerte d'automatisation à l'adresse de contact (lib/actions-automatisations.ts) : réservée de même, rattachée au compte
// administrateur (jamais sur la fiche d'un membre).
export const ACTIVITE_ALERTE_AUTOMATISATION = "automatisation.alerte_reservee";

// « Écrire à l'élève » (fiche d'un élève, app/(admin)/admin/actions.ts, ecrireEleve) : chaque e-mail de l'équipe, essai
// compris, est réservé avant l'envoi (activité au nom de l'élève, ou de l'administrateur pour un essai) et compté dans les
// facultatifs du jour, pour garder les liens de connexion.
export const ACTIVITE_EMAIL_EQUIPE = "email.equipe";

// E-mails facultatifs journalisés un par un (`Activite`, une ligne par e-mail réservé ou parti) : une seule liste pour
// les deux comptes du jour (facultatifsDuJour, facultatifsEnvoyesDuJour), pour qu'un type ajouté ici compte partout.
// Jury (pack Qualiopi) : convocation d'un candidat à son passage, invitation d'un juré (lib/qualiopi/jury/emails.ts).
const ACTIVITES_FACULTATIVES = [
  ACTIVITE_EMAIL_AUTOMATISATION,
  ACTIVITE_EMAIL_EQUIPE,
  ACTIVITE_ALERTE_AUTOMATISATION,
  "invitation.relancee",
  "qualiopi.relance",
  "qualiopi.froid",
  "qualiopi.convocation",
  "qualiopi.signature_demandee",
  "qualiopi.signature_remise",
  ...ACTIVITES_EMAILS_JURY,
];

function jourUtc(instant: Date) {
  const debut = new Date(instant);
  debut.setUTCHours(0, 0, 0, 0);
  return { debut, fin: new Date(debut.getTime() + 86_400_000) };
}

// Adresse en .invalid (comptes d'aperçu des admins, élèves fictifs de démonstration) : envoyerEmail (lib/email.ts) ne
// lui envoie rien, elle ne compte donc pas dans le quota. Les journaux et les rappels sont au nom du destinataire.
const DESTINATAIRE_REEL = { user: { email: { not: { endsWith: ".invalid" } } } } as const;

// Chaque e-mail parti est journalisé (`Activite`) : le compte reste juste même si le live est ensuite déplacé ou supprimé.
const envoyesLe = (type: string | string[], instant: Date) => {
  const { debut, fin } = jourUtc(instant);
  return prisma.activite.count({
    where: { type: typeof type === "string" ? type : { in: type }, createdAt: { gte: debut, lt: fin }, ...DESTINATAIRE_REEL },
  });
};
const finsEnvoyees = (instant: Date) => envoyesLe(Object.values(ACTIVITE_FIN), instant);

// Rappels du jour UTC de `instant` : ceux déjà partis, et ceux qui restent à envoyer ce jour-là (réservés d'avance).
export async function rappelsDuJour(instant: Date) {
  const { debut, fin } = jourUtc(instant);
  const [envoyes, aEnvoyer] = await Promise.all([
    envoyesLe("rappel.envoye", instant),
    prisma.rappelEvenement.count({
      where: {
        envoyeLe: null,
        essais: { lt: RAPPEL_ESSAIS },
        ...DESTINATAIRE_REEL,
        evenement: { debut: { gte: new Date(debut.getTime() + RAPPEL_AVANT_MS), lt: new Date(fin.getTime() + RAPPEL_AVANT_MS) } },
      },
    }),
  ]);
  return envoyes + aEnvoyer;
}

// Une demande de changement d'adresse (« Mon compte ») envoie deux e-mails : le lien à la nouvelle adresse, l'avis à l'ancienne.
export const EMAILS_PAR_CHANGEMENT_ADRESSE = 2;
const changementsAdresse = async (instant: Date) => EMAILS_PAR_CHANGEMENT_ADRESSE * (await envoyesLe("compte.adresse_demandee", instant));

// E-mails facultatifs du jour : notifications et messages de fin partis, changements d'adresse demandés et rappels du
// jour, partis ou à venir. Sert à décider d'en promettre un de plus, ou d'envoyer un message de fin (qui laisse passer
// les rappels déjà promis et attend le lendemain).
export async function facultatifsDuJour() {
  const maintenant = new Date();
  const [notifications, adresses, rappels, fins, automatisations] = await Promise.all([
    envoyesLe("notification.commentaire", maintenant),
    changementsAdresse(maintenant),
    rappelsDuJour(maintenant),
    finsEnvoyees(maintenant),
    envoyesLe(ACTIVITES_FACULTATIVES, maintenant),
  ]);
  return notifications + adresses + rappels + fins + automatisations;
}

// E-mails facultatifs réellement partis aujourd'hui : dernier garde-fou avant chaque rappel (live déplacé sur un jour déjà plein).
export async function facultatifsEnvoyesDuJour() {
  const maintenant = new Date();
  const [notifications, adresses, rappels, fins, automatisations] = await Promise.all([
    envoyesLe("notification.commentaire", maintenant),
    changementsAdresse(maintenant),
    envoyesLe("rappel.envoye", maintenant),
    finsEnvoyees(maintenant),
    envoyesLe(ACTIVITES_FACULTATIVES, maintenant),
  ]);
  return notifications + adresses + rappels + fins + automatisations;
}

// Réserve un e-mail d'accès d'automatisation dans les facultatifs du jour (60, dont il en reste toujours 40 pour se
// connecter) : sous verrou, pour qu'une rafale de poses ne dépasse pas le plafond, la réservation (activité comptée) est
// écrite avant l'envoi. Rend son identifiant, à libérer si l'envoi échoue, ou null si le plafond est atteint.
export async function reserverEmailAutomatisation(userId: string, details: { tag: string; reference: string }) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
    return (await tx.activite.create({ data: { userId, type: ACTIVITE_EMAIL_AUTOMATISATION, details }, select: { id: true } })).id;
  });
}

export async function libererEmailAutomatisation(id: string) {
  await prisma.activite.delete({ where: { id } }).catch((e: unknown) => console.error("[quota] réservation d'e-mail non libérée", id, e));
}

// Réserve un e-mail de l'équipe (« Écrire à l'élève ») dans les facultatifs du jour, sous le même verrou que les autres.
// Rend l'identifiant de la réservation (à libérer si Resend refuse), ou null si le plafond du jour est atteint.
export async function reserverEmailEquipe(userId: string, details: { objet: string; a: string; par: string; essai: boolean }) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
    return (await tx.activite.create({ data: { userId, type: ACTIVITE_EMAIL_EQUIPE, details }, select: { id: true } })).id;
  });
}
