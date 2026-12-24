import "server-only";
import { emailConvocation } from "@/emails/convocation";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoiConfigure, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { contactsReferents } from "@/lib/qualiopi/documents/convocation";
import { jourLong, plageJour } from "@/lib/qualiopi/documents/format";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { reunionsDuStagiaire } from "@/lib/qualiopi/salles";
import { facultatifsParJour, facultatifsDuJour } from "@/lib/quota-email";
import { EMAIL, FINE } from "@/lib/typographie";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";
import { urlApp } from "@/lib/organisme/contexte";

// E-mail de convocation d'un stagiaire, envoyé depuis sa fiche dans la session (bouton « Envoyer la convocation ») : il
// porte les dates, horaires, lieu ou lien de connexion et renvoie vers l'espace du stagiaire (/parcours), où la
// convocation se télécharge en PDF (lib/email.ts n'envoie pas de pièce jointe). Jamais à une adresse en .invalid.
// Compté dans les e-mails facultatifs du jour : la réservation (activité `qualiopi.convocation`, écrite avant l'envoi,
// effacée si Resend refuse) est faite sous verrou. Envoyé, il pose `Inscription.convocationEnvoyeeLe` et reste sur la
// fiche du stagiaire.

export const ACTIVITE_CONVOCATION = "qualiopi.convocation";

export type IssueConvocation = { ok: true; email: string; envoye: boolean } | { ok: false; erreur: string };

// Une erreur imprévue (base indisponible) ne remonte jamais au navigateur comme une panne réseau : elle est journalisée et dite.
export async function convoquer(inscriptionId: string, par: string): Promise<IssueConvocation> {
  try {
    return await convoquerSansFiletDeSecurite(inscriptionId, par);
  } catch (erreur) {
    console.error(`[qualiopi] convocation non préparée (inscription ${inscriptionId})`, erreur);
    return { ok: false, erreur: "La convocation n’a pas pu être préparée. Réessayez dans un instant." };
  }
}

// Clé d'idempotence stable pour une inscription et un jour UTC (Resend la garde 24 h) : un nouvel essai après une réponse
// perdue ne fait jamais partir une seconde convocation le même jour.
const cleDuJour = (inscriptionId: string) => `qualiopi-convocation/${inscriptionId}/${new Date().toISOString().slice(0, 10)}`;

async function convoquerSansFiletDeSecurite(inscriptionId: string, par: string): Promise<IssueConvocation> {
  const [ins, reglages] = await Promise.all([
    prisma.inscription.findUnique({
      where: { id: inscriptionId },
      select: {
        userId: true,
        sessionId: true,
        statut: true,
        user: { select: { name: true, email: true } },
        session: {
          select: { nom: true, debut: true, fin: true, modalite: true, lieu: true, horaires: true, lienVisio: true, formation: { select: { titre: true } } },
        },
      },
    }),
    lireReglagesQualiopi(),
  ]);
  if (!ins) return { ok: false, erreur: "Ce stagiaire n’est plus inscrit. Rechargez la page." };
  if (ins.statut === "ABANDON") return { ok: false, erreur: `Ce stagiaire a abandonné la formation${FINE}: aucune convocation à envoyer.` };
  if (adresseSansEnvoi(ins.user.email))
    return { ok: false, erreur: `Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} ne peut partir, la convocation n’est pas envoyée.` };
  if (!reglages.organisme.raisonSociale) return { ok: false, erreur: "Renseignez d’abord la raison sociale de l’organisme dans Réglages, onglet Organisme." };

  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
    return (
      await tx.activite.create({
        data: { userId: ins.userId, type: ACTIVITE_CONVOCATION, details: { sessionId: ins.sessionId, inscriptionId, session: ins.session.nom, par } },
        select: { id: true },
      })
    ).id;
  });
  if (!reservation) return { ok: false, erreur: "Le plafond des e-mails facultatifs du jour est atteint. Réessayez demain." };

  const { session } = ins;
  const reunions = await reunionsDuStagiaire(inscriptionId);
  const lieu = [LIBELLES_MODALITE[session.modalite], session.lieu].filter(Boolean).join(" · ");
  const contacts = contactsReferents(reglages.organisme);
  try {
    await envoyerEmail({
      a: ins.user.email,
      ...emailConvocation({
        prenom: ins.user.name.trim().split(/\s+/)[0] || undefined,
        organisme: reglages.organisme.raisonSociale,
        formation: session.formation.titre,
        session: session.nom,
        dates: `Du ${jourLong(session.debut)} au ${jourLong(session.fin)}`,
        horaires: session.horaires,
        lieu,
        lienVisio: session.modalite === "PRESENTIEL" ? null : session.lienVisio,
        reunions: reunions.map((r) => ({ quand: [plageJour(r.debut, r.fin), r.intitule].filter(Boolean).join(", "), salles: r.salles })),
        contacts,
        accueilALire: Boolean(reglages.livretMd || reglages.reglementMd),
        url: new URL("/parcours", urlApp()).toString(),
      }),
      cleIdempotence: cleDuJour(inscriptionId),
    });
  } catch (erreur) {
    await prisma.activite
      .delete({ where: { id: reservation } })
      .catch((e: unknown) => console.error("[qualiopi] convocation réservée non effacée", reservation, e));
    console.error(`[qualiopi] convocation non envoyée (inscription ${inscriptionId})`, erreur);
    return {
      ok: false,
      erreur:
        erreur instanceof ErreurEnvoi && erreur.temporaire
          ? "La convocation n’est peut-être pas partie (service d’envoi indisponible ou réponse perdue). Réessayez : si elle était partie, elle ne sera pas envoyée deux fois."
          : "La convocation n’est pas partie.",
    };
  }
  // L'e-mail est parti : un échec d'écriture de la date ne doit pas le faire passer pour un échec (un nouvel essai
  // repartirait). L'activité `qualiopi.convocation` en garde la trace.
  await prisma.inscription
    .updateMany({ where: { id: inscriptionId }, data: { convocationEnvoyeeLe: new Date() } })
    .catch((e: unknown) => console.error(`[qualiopi] convocation partie mais date non notée (inscription ${inscriptionId}, activité ${reservation})`, e));
  return { ok: true, email: ins.user.email, envoye: envoiConfigure() };
}
