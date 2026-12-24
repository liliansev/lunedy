import "server-only";
import { createHash } from "node:crypto";
import { emailConvocationJury } from "@/emails/convocation-jury";
import { emailInvitationJure } from "@/emails/invitation-jure";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoiConfigure, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { partiesParis } from "@/lib/heure-paris";
import { urlApp } from "@/lib/organisme/contexte";
import { heure, jourLong } from "@/lib/qualiopi/documents/format";
import { ACTIVITE_JURY } from "@/lib/qualiopi/jury/activites";
import { libelleCertification, lireInstantane } from "@/lib/qualiopi/jury/instantane";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { facultatifsDuJour, facultatifsParJour } from "@/lib/quota-email";
import { EMAIL, FINE } from "@/lib/typographie";

// E-mails des épreuves de certification avec jury (pack Qualiopi) : convocation d'un candidat à son passage et
// invitation d'un juré. Mêmes garde-fous que la convocation à une session (lib/qualiopi/convocation.ts) :
// - jamais vers une adresse en .invalid (refusé et dit, pas « envoyé ») ;
// - compté dans les e-mails facultatifs du jour (lib/quota-email.ts) : la réservation (activité journalisée, écrite
//   avant l'envoi sous le verrou `quota:facultatifs`) est effacée si Resend refuse ;
// - pas de second envoi le même jour (jour UTC, celui du quota) pour le même contenu : même passage au même horaire,
//   même juré avec le même planning. Un passage décalé dans la journée peut donc être convoqué de nouveau ;
// - clé d'idempotence Resend par contenu : un nouvel essai après une réponse perdue ne fait rien partir deux fois ;
// - envoi en masse séquentiel, 40 au plus par appel, arrêté au plafond du jour ;
// - liens par urlApp() (organisme courant), jamais l'adresse de l'installation.

export type RaisonRefus = "fictif" | "plafond" | "deja" | "inapte" | "echec";
export type IssueEmailJury = { ok: true; email: string; envoye: boolean } | { ok: false; erreur: string; raison: RaisonRefus };
export type BilanEnvoi = { envoyes: number; fictifs: number; deja: number; inaptes: number; echecs: number; plafond: number; simulation: boolean };

export const ENVOIS_PAR_APPEL = 40;

const PLAFOND = "Le plafond des e-mails facultatifs du jour est atteint. Réessayez demain.";
const ADRESSE_FICTIVE = `Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} ne peut partir.`;
const SANS_ORGANISME = "Renseignez d’abord la raison sociale de l’organisme dans Réglages, onglet Organisme.";

const refus = (raison: RaisonRefus, erreur: string): IssueEmailJury => ({ ok: false, raison, erreur });

function debutJourUtc(instant: Date) {
  const d = new Date(instant);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long" });
// « Jeudi 3 décembre 2026 » (jour de Paris)
const jourComplet = (d: Date) => {
  const texte = `${JOUR_SEMAINE.format(d)} ${jourLong(d)}`;
  return texte.charAt(0).toUpperCase() + texte.slice(1);
};
// « de 9 h 00 à 9 h 30 »
const horaire = (debut: Date, fin: Date) => `de ${heure(debut)} à ${heure(fin)}`;
const prenomDe = (nom: string) => nom.trim().split(/\s+/)[0] || undefined;

// Réserve un e-mail facultatif sous verrou, sauf si le même contenu est déjà parti aujourd'hui. Rend l'identifiant de
// la réservation (à effacer si l'envoi échoue), ou la raison du refus.
async function reserver(
  userId: string,
  type: string,
  details: Record<string, string | number>,
  memeContenu: Record<string, string>,
  maintenant: Date,
): Promise<{ id: string } | { raison: "deja" | "plafond" }> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    const deja = await tx.activite.count({
      where: {
        userId,
        type,
        createdAt: { gte: debutJourUtc(maintenant) },
        AND: Object.entries(memeContenu).map(([cle, valeur]) => ({ details: { path: [cle], equals: valeur } })),
      },
    });
    if (deja) return { raison: "deja" as const };
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return { raison: "plafond" as const };
    return (await tx.activite.create({ data: { userId, type, details }, select: { id: true } })) satisfies { id: string };
  });
}

async function liberer(id: string) {
  await prisma.activite.delete({ where: { id } }).catch((e: unknown) => console.error("[jury] réservation d’e-mail non effacée", id, e));
}

function erreurEnvoi(quoi: string, erreur: unknown): IssueEmailJury {
  return refus(
    "echec",
    erreur instanceof ErreurEnvoi && erreur.temporaire
      ? `${quoi} n’est peut-être pas partie (service d’envoi indisponible ou réponse perdue). Réessayez${FINE}: si elle était partie, elle ne sera pas envoyée deux fois.`
      : `${quoi} n’est pas partie.`,
  );
}

const certificationDe = (e: {
  instantane: unknown;
  grille: { certificationType: "RNCP" | "RS" | "AUTRE"; certificationCode: string | null; certificationIntitule: string };
}) => {
  const copie = lireInstantane(e.instantane);
  return copie
    ? libelleCertification(copie.certification)
    : libelleCertification({ type: e.grille.certificationType, code: e.grille.certificationCode, intitule: e.grille.certificationIntitule });
};

const SELECTION_EPREUVE = {
  id: true,
  intitule: true,
  modalite: true,
  lieu: true,
  lienVisio: true,
  dureePresentationMin: true,
  dureeQuestionsMin: true,
  instantane: true,
  grille: { select: { titre: true, certificationType: true, certificationCode: true, certificationIntitule: true } },
  session: { select: { id: true, nom: true } },
} as const;

// Lieu ou lien manquant : la convocation et l'invitation ne partent pas sans dire où se passe l'épreuve
function manqueOu(e: { modalite: "PRESENTIEL" | "VISIO"; lieu: string | null; lienVisio: string | null }) {
  if (e.modalite === "VISIO" && !e.lienVisio) return "Ajoutez le lien de la visio à l’épreuve avant d’envoyer.";
  if (e.modalite === "PRESENTIEL" && !e.lieu) return "Indiquez le lieu de l’épreuve avant d’envoyer.";
  return null;
}

// ---------- Convocation d'un candidat ----------

// Une erreur imprévue (base indisponible) ne remonte jamais au navigateur comme une panne réseau : journalisée et dite.
export async function convoquerPassage(passageId: string, par: string, maintenant: Date = new Date()): Promise<IssueEmailJury> {
  try {
    return await convoquerSansFilet(passageId, par, maintenant);
  } catch (erreur) {
    console.error(`[jury] convocation non préparée (passage ${passageId})`, erreur);
    return refus("echec", "La convocation n’a pas pu être préparée. Réessayez dans un instant.");
  }
}

async function convoquerSansFilet(passageId: string, par: string, maintenant: Date): Promise<IssueEmailJury> {
  const [p, reglages] = await Promise.all([
    prisma.passageEpreuve.findUnique({
      where: { id: passageId },
      select: {
        debut: true,
        fin: true,
        statut: true,
        figeLe: true,
        reporteDepuis: true,
        inscription: { select: { id: true, userId: true, statut: true, user: { select: { name: true, email: true } } } },
        epreuve: { select: SELECTION_EPREUVE },
      },
    }),
    lireReglagesQualiopi(),
  ]);
  if (!p) return refus("inapte", "Ce passage n’existe plus. Rechargez la page.");
  if (p.inscription.statut === "ABANDON") return refus("inapte", `Ce stagiaire a abandonné la formation${FINE}: aucune convocation à envoyer.`);
  if (p.figeLe || p.statut === "PASSE" || p.statut === "ABSENT") return refus("inapte", `Ce passage a déjà eu lieu${FINE}: aucune convocation à envoyer.`);
  if (!p.debut || !p.fin) return refus("inapte", `Ce passage n’a pas encore d’horaire${FINE}: planifiez-le d’abord.`);
  if (p.debut <= maintenant) return refus("inapte", `L’horaire de ce passage est passé${FINE}: changez-le avant de convoquer.`);
  const ou = manqueOu(p.epreuve);
  if (ou) return refus("inapte", ou);
  if (adresseSansEnvoi(p.inscription.user.email)) return refus("fictif", `${ADRESSE_FICTIVE} La convocation n’est pas envoyée.`);
  if (!reglages.organisme.raisonSociale) return refus("inapte", SANS_ORGANISME);

  const debutIso = p.debut.toISOString();
  const reservation = await reserver(
    p.inscription.userId,
    ACTIVITE_JURY.convocation,
    { passageId, epreuveId: p.epreuve.id, sessionId: p.epreuve.session.id, session: p.epreuve.session.nom, debut: debutIso, par },
    { passageId, debut: debutIso },
    maintenant,
  );
  if ("raison" in reservation)
    return reservation.raison === "plafond"
      ? refus("plafond", PLAFOND)
      : refus("deja", `La convocation à cet horaire est déjà partie aujourd’hui${FINE}: elle n’est pas renvoyée.`);

  const e = p.epreuve;
  try {
    await envoyerEmail({
      a: p.inscription.user.email,
      ...emailConvocationJury({
        prenom: prenomDe(p.inscription.user.name),
        organisme: reglages.organisme.raisonSociale,
        epreuve: e.intitule ?? e.grille.titre,
        certification: certificationDe(e),
        session: e.session.nom,
        jour: jourComplet(p.debut),
        horaire: horaire(p.debut, p.fin),
        modalite: e.modalite,
        lieu: e.lieu,
        lienVisio: e.lienVisio,
        dureePresentationMin: e.dureePresentationMin,
        dureeQuestionsMin: e.dureeQuestionsMin,
        decale: p.reporteDepuis !== null,
        url: new URL("/parcours", urlApp()).toString(),
      }),
      cleIdempotence: `qualiopi-jury-convocation/${passageId}/${p.debut.getTime()}`,
    });
  } catch (erreur) {
    await liberer(reservation.id);
    console.error(`[jury] convocation non envoyée (passage ${passageId})`, erreur);
    return erreurEnvoi("La convocation", erreur);
  }
  // Parti : un échec d'écriture de la date ne doit pas le faire passer pour un échec (l'activité en garde la trace).
  // Seulement si l'horaire n'a pas bougé entre-temps (sinon la convocation partie n'est déjà plus la bonne).
  await prisma.passageEpreuve
    .updateMany({ where: { id: passageId, debut: p.debut }, data: { invitationEnvoyeeLe: maintenant } })
    .catch((err: unknown) => console.error(`[jury] convocation partie mais date non notée (passage ${passageId}, activité ${reservation.id})`, err));
  return { ok: true, email: p.inscription.user.email, envoye: envoiConfigure() };
}

// Convoque plusieurs candidats d'une épreuve, l'un après l'autre (40 au plus), et s'arrête au plafond du jour.
export async function convoquerPassages(epreuveId: string, passageIds: string[], par: string): Promise<BilanEnvoi> {
  const ids = (await prisma.passageEpreuve.findMany({ where: { epreuveId, id: { in: passageIds } }, select: { id: true } })).map((p) => p.id);
  return enSerie(ids.slice(0, ENVOIS_PAR_APPEL), (id) => convoquerPassage(id, par));
}

async function enSerie(ids: string[], envoyer: (id: string) => Promise<IssueEmailJury>): Promise<BilanEnvoi> {
  const bilan: BilanEnvoi = { envoyes: 0, fictifs: 0, deja: 0, inaptes: 0, echecs: 0, plafond: 0, simulation: !envoiConfigure() };
  for (const [i, id] of ids.entries()) {
    const issue = await envoyer(id);
    if (issue.ok) bilan.envoyes += 1;
    else if (issue.raison === "plafond") {
      bilan.plafond = ids.length - i;
      break;
    } else if (issue.raison === "fictif") bilan.fictifs += 1;
    else if (issue.raison === "deja") bilan.deja += 1;
    else if (issue.raison === "inapte") bilan.inaptes += 1;
    else bilan.echecs += 1;
  }
  return bilan;
}

// ---------- Invitation d'un juré ----------

export async function inviterJure(epreuveId: string, userId: string, par: string, maintenant: Date = new Date()): Promise<IssueEmailJury> {
  try {
    return await inviterSansFilet(epreuveId, userId, par, maintenant);
  } catch (erreur) {
    console.error(`[jury] invitation non préparée (épreuve ${epreuveId}, juré ${userId})`, erreur);
    return refus("echec", "L’invitation n’a pas pu être préparée. Réessayez dans un instant.");
  }
}

// Passages à venir d'un juré dans une épreuve : planifiés, pas encore évalués, candidat toujours en formation
const passagesAVenir = (epreuveId: string, maintenant: Date, userId?: string) => ({
  epreuveId,
  figeLe: null,
  statut: "PLANIFIE" as const,
  debut: { gt: maintenant },
  fin: { not: null },
  inscription: { statut: { not: "ABANDON" as const } },
  ...(userId ? { jures: { some: { userId } } } : {}),
});

async function inviterSansFilet(epreuveId: string, userId: string, par: string, maintenant: Date): Promise<IssueEmailJury> {
  const [jure, epreuve, passages, reglages] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, role: true } }),
    prisma.epreuveCertification.findUnique({ where: { id: epreuveId }, select: SELECTION_EPREUVE }),
    prisma.passageEpreuve.findMany({
      where: passagesAVenir(epreuveId, maintenant, userId),
      orderBy: { debut: "asc" },
      select: { id: true, debut: true, fin: true, inscription: { select: { user: { select: { name: true } } } } },
    }),
    lireReglagesQualiopi(),
  ]);
  if (!epreuve) return refus("inapte", "Cette épreuve n’existe plus. Rechargez la page.");
  if (!jure || (jure.role !== "ADMIN" && jure.role !== "FORMATEUR" && jure.role !== "JURY"))
    return refus("inapte", "Ce compte n’est plus juré. Rechargez la page.");
  if (!passages.length) return refus("inapte", `${jure.name} n’a aucun passage à venir dans cette épreuve.`);
  const ou = manqueOu(epreuve);
  if (ou) return refus("inapte", ou);
  if (adresseSansEnvoi(jure.email)) return refus("fictif", `${ADRESSE_FICTIVE} L’invitation n’est pas envoyée.`);
  if (!reglages.organisme.raisonSociale) return refus("inapte", SANS_ORGANISME);

  // Empreinte du planning du juré : un planning changé dans la journée peut lui être renvoyé, le même non
  const planning = createHash("sha256")
    .update(passages.map((p) => `${p.id}@${p.debut!.getTime()}-${p.fin!.getTime()}`).join(","))
    .digest("hex")
    .slice(0, 16);
  const reservation = await reserver(
    userId,
    ACTIVITE_JURY.invitation,
    { epreuveId, sessionId: epreuve.session.id, session: epreuve.session.nom, passages: passages.length, planning, par },
    { epreuveId, planning },
    maintenant,
  );
  if ("raison" in reservation)
    return reservation.raison === "plafond"
      ? refus("plafond", PLAFOND)
      : refus("deja", `${jure.name} a déjà reçu ce planning aujourd’hui${FINE}: l’invitation n’est pas renvoyée.`);

  // Un encadré par jour de Paris, dans l'ordre des horaires
  const journees: { cle: string; jour: string; passages: string[] }[] = [];
  for (const p of passages) {
    const cle = partiesParis(p.debut!).jour;
    let journee = journees.at(-1);
    if (journee?.cle !== cle) journees.push((journee = { cle, jour: jourComplet(p.debut!), passages: [] }));
    journee.passages.push(`${heure(p.debut!)} à ${heure(p.fin!)} · ${p.inscription.user.name}`);
  }
  try {
    await envoyerEmail({
      a: jure.email,
      ...emailInvitationJure({
        prenom: prenomDe(jure.name),
        organisme: reglages.organisme.raisonSociale,
        epreuve: epreuve.intitule ?? epreuve.grille.titre,
        certification: certificationDe(epreuve),
        session: epreuve.session.nom,
        modalite: epreuve.modalite,
        lieu: epreuve.lieu,
        lienVisio: epreuve.lienVisio,
        dureePresentationMin: epreuve.dureePresentationMin,
        dureeQuestionsMin: epreuve.dureeQuestionsMin,
        journees: journees.map(({ jour, passages: lignes }) => ({ jour, passages: lignes })),
        url: new URL("/jury", urlApp()).toString(),
      }),
      cleIdempotence: `qualiopi-jury-invitation/${epreuveId}/${userId}/${planning}`,
    });
  } catch (erreur) {
    await liberer(reservation.id);
    console.error(`[jury] invitation non envoyée (épreuve ${epreuveId}, juré ${userId})`, erreur);
    return erreurEnvoi("L’invitation", erreur);
  }
  return { ok: true, email: jure.email, envoye: envoiConfigure() };
}

// Invite chaque juré désigné sur un passage à venir de l'épreuve, l'un après l'autre (40 au plus).
export async function inviterJures(epreuveId: string, par: string, maintenant: Date = new Date()): Promise<BilanEnvoi> {
  const jures = await prisma.passageJure.findMany({
    where: { passage: passagesAVenir(epreuveId, maintenant) },
    distinct: ["userId"],
    orderBy: { userId: "asc" },
    select: { userId: true },
  });
  return enSerie(
    jures.slice(0, ENVOIS_PAR_APPEL).map((j) => j.userId),
    (userId) => inviterJure(epreuveId, userId, par, maintenant),
  );
}
