import "server-only";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { Prisma } from "@/generated/prisma/client";
import { envoyerLienBienvenue } from "@/lib/acces";
import { prisma } from "@/lib/db";
import { ACTIVITE_INVITATION } from "@/lib/eleves";
import { adresseDuSite, alerterAdmin, messageCourt } from "@/lib/offres";
import { pourChaqueOrganisme } from "@/lib/organisme/taches";

// E-mail d'accès d'un achat qui n'est pas parti (Resend en panne, quota du jour atteint, adresse refusée) : l'acheteur a
// payé et ne sait pas comment entrer. La file est l'activité « acces.email_non_envoye » écrite par lib/acces.ts : un tour
// la relit, renvoie l'e-mail aux échéances ci-dessous et prévient l'équipe si le premier renvoi échoue aussi, puis quand
// il renonce. Rien à renvoyer si l'élève s'est connecté depuis, si l'équipe a renvoyé le lien, ou si l'accès est retiré.
// Chaque essai est réservé avant l'envoi (AlerteEnvoyee, « email-achat/<paiement>/<essai> ») : deux serveurs qui se
// croisent pendant une mise en ligne n'écrivent pas deux fois. Après un arrêt, un seul essai rattrape les échéances
// passées.

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
// Le dernier essai, à 24 h, passe toujours le minuit UTC où le quota du jour de Resend repart à zéro.
const ESSAIS_MS = [5 * MINUTE, 30 * MINUTE, 2 * HEURE, 6 * HEURE, 24 * HEURE];
const FILE_MS = ESSAIS_MS[ESSAIS_MS.length - 1] + 2 * HEURE;
const TOUR_MS = MINUTE;
const NON_ENVOYE = "acces.email_non_envoye";
const RENVOYE = "acces.email_renvoye";

const essaiReserve = (cle: string) =>
  prisma.alerteEnvoyee.create({ data: { cle } }).then(
    () => true,
    (erreur: unknown) => {
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return false;
      throw erreur;
    },
  );

async function renvoyer(echec: { userId: string; details: Prisma.JsonValue; createdAt: Date }, maintenant: Date) {
  const { reference } = echec.details as { reference: string };
  const essai = ESSAIS_MS.filter((delai) => maintenant.getTime() - echec.createdAt.getTime() >= delai).length;
  if (!essai) return;
  const depuis = { gt: echec.createdAt };
  const [acces, regle, session] = await Promise.all([
    prisma.acces.findFirst({
      where: { userId: echec.userId, reference, retireLe: null, offreId: { not: null } },
      select: { offre: { select: { id: true, nom: true } }, user: { select: { name: true, email: true } } },
    }),
    prisma.activite.findFirst({
      where: {
        userId: echec.userId,
        createdAt: depuis,
        OR: [{ type: { in: Object.values(ACTIVITE_INVITATION) } }, { type: RENVOYE, details: { path: ["reference"], equals: reference } }],
      },
      select: { id: true },
    }),
    prisma.session.findFirst({ where: { userId: echec.userId, updatedAt: depuis }, select: { id: true } }),
  ]);
  if (!acces?.offre || regle || session) return;
  if (!(await essaiReserve(`email-achat/${reference}/${essai}`))) return;

  const { offre, user } = acces;
  try {
    await envoyerLienBienvenue(user.email, null, { offreId: offre.id, achat: true });
  } catch (erreur) {
    console.error(`[email-achat] essai ${essai} sur ${ESSAIS_MS.length} en échec`, reference, erreur);
    await prevenir({ userId: echec.userId, reference, offre: offre.nom, eleve: `${user.name} (${user.email})`, erreur, dernier: essai === ESSAIS_MS.length });
    return;
  }
  console.info(`[email-achat] e-mail d'accès renvoyé (essai ${essai})`, reference);
  await prisma.activite.create({ data: { userId: echec.userId, type: RENVOYE, details: { offre: offre.nom, reference } } });
}

async function prevenir(p: { userId: string; reference: string; offre: string; eleve: string; erreur: unknown; dernier: boolean }) {
  await alerterAdmin(
    `email-achat/${p.reference}/alerte${p.dernier ? "-fin" : ""}`,
    emailAlerteAdmin({
      sujet: "un acheteur n’a pas reçu son e-mail d’accès",
      resume: `L’accès est ouvert, mais l’e-mail qui donne le lien de connexion n’est pas parti${p.dernier ? ", même après tous les essais" : ""}.`,
      faits: [
        ["Élève", p.eleve],
        ["Offre", p.offre],
        ["Paiement", p.reference],
        ["Erreur", messageCourt(p.erreur)],
      ],
      aFaire: `écrivez à l’élève depuis votre messagerie : il se connecte sur ${adresseDuSite("/connexion")} avec l’adresse ci-dessus. ${
        p.dernier
          ? "Le serveur n’essaiera plus : vous pouvez aussi renvoyer le lien depuis le menu de l’accès, sur sa fiche."
          : "Le serveur réessaie seul 30 minutes, 2 heures, 6 heures puis 24 heures après l’achat, et le note sur sa fiche quand l’e-mail part."
      }`,
      lien: { libelle: "Ouvrir la fiche de l’élève", url: adresseDuSite(`/admin/eleves/${p.userId}`) },
    }),
  );
}

export async function renvoyerEmailsAchat(maintenant = new Date()) {
  const echecs = await prisma.activite.findMany({
    where: {
      type: NON_ENVOYE,
      createdAt: { gte: new Date(maintenant.getTime() - FILE_MS) },
      // Paiements Creem (ch_…) et Stripe (cs_…) ; un participant ajouté à la main porte une autre référence
      OR: ["ch_", "cs_"].map((prefixe) => ({ details: { path: ["reference"], string_starts_with: prefixe } })),
    },
    orderBy: { createdAt: "asc" },
    select: { userId: true, details: true, createdAt: true },
  });
  for (const echec of echecs)
    await renvoyer(echec, maintenant).catch((erreur: unknown) => console.error("[email-achat] renvoi en échec", echec.details, erreur));
}

const globale = globalThis as unknown as { tourEmailsAchat?: ReturnType<typeof setInterval> };

export function demarrerEmailsAchat() {
  if (globale.tourEmailsAchat) return;
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try {
      await pourChaqueOrganisme("email-achat", () => renvoyerEmailsAchat());
    } finally {
      enCours = false;
    }
  };
  const lancer = () => tour().catch((erreur) => console.error("[email-achat] tour en échec", erreur));
  globale.tourEmailsAchat = setInterval(lancer, TOUR_MS);
  globale.tourEmailsAchat.unref();
  lancer();
}
