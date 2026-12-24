import "server-only";
import { emailAlerteAdmin } from "@/emails/alerte-admin";
import { emailSignatureConvention } from "@/emails/signature-convention";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi, envoiConfigure, envoyerEmail, ErreurEnvoi } from "@/lib/email";
import { adresseDuSite, alerterAdmin } from "@/lib/offres";
import { manquesConvention, modeleConvention, pdfConvention } from "@/lib/qualiopi/documents/convention";
import { contexteInscription } from "@/lib/qualiopi/documents/donnees";
import { jourLong } from "@/lib/qualiopi/documents/format";
import { pdfSigne } from "@/lib/qualiopi/documents/preuve-signature";
import { traceSuffisant } from "@/lib/qualiopi/emargement-regles";
import { lienConvention } from "@/lib/qualiopi/lien-convention";
import { lireReglagesQualiopi, manquesOrganisme } from "@/lib/qualiopi/organisme";
import { empreinteFichier, empreinteSignature } from "@/lib/qualiopi/signature-convention-regles";
import { facultatifsDuJour, facultatifsParJour } from "@/lib/quota-email";
import { EMAIL, FINE } from "@/lib/typographie";

// Signature en ligne d'une convention (entreprise, financeur) ou d'un contrat (particulier), sans service extérieur :
// 1. l'administration l'envoie : le PDF est produit une fois, gardé en base avec son empreinte, plus jamais refait ;
// 2. le signataire l'ouvre depuis le lien reçu, donne son accord et trace sa signature ;
// 3. l'administration signe pour l'organisme : l'exemplaire final est l'original suivi de sa page de signatures.
// Une demande en cours par inscription. Pour changer le document, on annule et on renvoie : rien n'est effacé.

export const ACTIVITE_DEMANDE = "qualiopi.signature_demandee";
export const ACTIVITE_REMISE = "qualiopi.signature_remise";

type Origine = { ip: string | null; userAgent: string | null };
type Refus = { ok: false; erreur: string };
export type IssueEnvoi = { ok: true; email: string; envoye: boolean } | Refus;

const refus = (erreur: string): Refus => ({ ok: false, erreur });
const TRACE = "Signez dans le cadre avec votre signature habituelle.";
const CHANGEE = "Ce document a changé entre-temps. Rechargez la page.";

// Sans les fichiers : c'est ce que lisent les écrans
const LEGER = {
  id: true,
  inscriptionId: true,
  statut: true,
  modele: true,
  fichier: true,
  signataireNom: true,
  signataireQualite: true,
  signataireEmail: true,
  envoyeLe: true,
  relanceLe: true,
  consulteLe: true,
  clientSigneLe: true,
  organismeSigneLe: true,
} satisfies Prisma.SignatureConventionSelect;

const contexteEmail = {
  inscription: {
    select: {
      userId: true,
      sessionId: true,
      statut: true,
      user: { select: { name: true } },
      session: { select: { nom: true, debut: true, fin: true, formation: { select: { titre: true } } } },
    },
  },
} satisfies Prisma.SignatureConventionSelect;

type PourEmail = Prisma.SignatureConventionGetPayload<{ select: typeof LEGER & typeof contexteEmail }>;

async function reserver(d: PourEmail, type: string, details: Prisma.InputJsonObject) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('quota:facultatifs'))`;
    if ((await facultatifsDuJour()) >= facultatifsParJour()) return null;
    const { id } = await tx.activite.create({ data: { userId: d.inscription.userId, type, details }, select: { id: true } });
    return id;
  });
}

// Envoi réservé dans le quota du jour, rendu si le service d'envoi refuse
async function envoyer(d: PourEmail, etape: "demande" | "relance" | "signe", par: string): Promise<IssueEnvoi & { incertain?: boolean }> {
  if (adresseSansEnvoi(d.signataireEmail)) return refus(`Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} ne peut partir.`);
  const { session } = d.inscription;
  const reservation = await reserver(d, etape === "signe" ? ACTIVITE_REMISE : ACTIVITE_DEMANDE, {
    sessionId: d.inscription.sessionId,
    inscriptionId: d.inscriptionId,
    signatureId: d.id,
    session: session.nom,
    a: d.signataireEmail,
    relance: etape === "relance",
    par,
  });
  if (!reservation) return refus("Le plafond des e-mails facultatifs du jour est atteint. Réessayez demain.");
  const { organisme } = await lireReglagesQualiopi();
  try {
    await envoyerEmail({
      a: d.signataireEmail,
      ...emailSignatureConvention({
        etape,
        nom: d.signataireNom,
        organisme: organisme.raisonSociale,
        contrat: d.modele === "contrat",
        formation: session.formation.titre,
        session: session.nom,
        stagiaire: d.inscription.user.name,
        dates: `Du ${jourLong(session.debut)} au ${jourLong(session.fin)}`,
        url: lienConvention(d.id),
      }),
      cleIdempotence: `qualiopi-signature/${etape}/${d.id}/${new Date().toISOString().slice(0, 10)}`,
    });
    return { ok: true, email: d.signataireEmail, envoye: envoiConfigure() };
  } catch (erreur) {
    await prisma.activite.delete({ where: { id: reservation } }).catch((e: unknown) => console.error("[qualiopi] envoi réservé non effacé", reservation, e));
    console.error(`[qualiopi] signature en ligne, ${etape} non envoyée (${d.id})`, erreur);
    const incertain = erreur instanceof ErreurEnvoi && erreur.temporaire;
    return {
      ...refus(incertain ? `L’${EMAIL} n’est peut-être pas parti. Relancez le signataire dans un instant.` : `L’${EMAIL} n’est pas parti. Vérifiez l’adresse.`),
      incertain,
    };
  }
}

// ---------- Administration : envoi, relance, annulation, signature de l'organisme ----------

export async function demanderSignature(
  a: { inscriptionId: string; nom: string; qualite: string | null; email: string },
  par: { id: string; email: string },
): Promise<IssueEnvoi> {
  const ctx = await contexteInscription(a.inscriptionId);
  if (!ctx) return refus("Ce stagiaire n’est plus inscrit. Rechargez la page.");
  if (ctx.inscription.statut === "ABANDON") return refus("Ce stagiaire a abandonné la formation.");
  const modele = modeleConvention(ctx.inscription);
  if (!modele) return refus("Formation financée par le CPF : aucune convention à signer.");
  const manques = [...ctx.manques, ...manquesConvention(ctx)];
  if (manques.length) return refus(`Il manque ${manques.join(", ")}.`);
  if (adresseSansEnvoi(a.email)) return refus(`Adresse fictive (.invalid)${FINE}: aucun ${EMAIL} ne peut partir.`);

  const maintenant = new Date();
  const { buffer, fichier } = await pdfConvention(ctx, modele, maintenant, { nom: a.nom, qualite: a.qualite });
  let demande: PourEmail;
  try {
    demande = await prisma.signatureConvention.create({
      data: {
        inscriptionId: a.inscriptionId,
        modele,
        fichier,
        original: new Uint8Array(buffer),
        originalEmpreinte: empreinteFichier(buffer),
        signataireNom: a.nom,
        signataireQualite: a.qualite,
        signataireEmail: a.email,
        envoyeParId: par.id,
      },
      select: { ...LEGER, ...contexteEmail },
    });
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002")
      return refus("Ce document est déjà envoyé à signer. Rechargez la page.");
    throw erreur;
  }
  const r = await envoyer(demande, "demande", par.email);
  // Refus certain : personne n'a reçu le lien, la demande n'a pas existé. Sinon elle reste, à relancer.
  if (!r.ok && !r.incertain) {
    await prisma.signatureConvention.deleteMany({ where: { id: demande.id, statut: "ENVOYEE" } });
    return r;
  }
  await prisma.$transaction([
    prisma.signatureConvention.updateMany({ where: { id: demande.id }, data: { envoyeLe: maintenant } }),
    prisma.inscription.updateMany({ where: { id: a.inscriptionId, conventionEditeeLe: null }, data: { conventionEditeeLe: maintenant } }),
  ]);
  return r;
}

export async function relancerSignature(id: string, par: string): Promise<IssueEnvoi> {
  const demande = await prisma.signatureConvention.findFirst({ where: { id, active: true, statut: "ENVOYEE" }, select: { ...LEGER, ...contexteEmail } });
  if (!demande) return refus(CHANGEE);
  const r = await envoyer(demande, "relance", par);
  if (r.ok) await prisma.signatureConvention.updateMany({ where: { id }, data: { relanceLe: new Date() } });
  return r;
}

// Le lien cesse de fonctionner ; le document et ses signatures restent en base et au dossier d'audit
export async function annulerSignature(id: string, par: string): Promise<{ ok: true } | Refus> {
  const demande = await prisma.signatureConvention.findFirst({ where: { id, active: true }, select: { ...LEGER, ...contexteEmail } });
  if (!demande) return refus(CHANGEE);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.signatureConvention.updateMany({ where: { id, active: true }, data: { active: null, statut: "ANNULEE", annuleLe: new Date() } });
    if (!count) return;
    await tx.activite.create({
      data: {
        userId: demande.inscription.userId,
        type: "qualiopi.signature_annulee",
        details: { inscriptionId: demande.inscriptionId, signatureId: id, session: demande.inscription.session.nom, statut: demande.statut, par },
      },
    });
  });
  return { ok: true };
}

export async function contresigner(
  a: { id: string; nom: string; qualite: string | null; trace: string } & Origine,
  par: { id: string; email: string },
): Promise<{ ok: true; email: string; remis: boolean } | Refus> {
  if (!traceSuffisant(a.trace)) return refus(TRACE);
  const [d, reglages] = await Promise.all([prisma.signatureConvention.findFirst({ where: { id: a.id, active: true } }), lireReglagesQualiopi()]);
  if (!d || d.statut !== "SIGNEE_CLIENT" || !d.clientTrace || !d.clientSigneLe || !d.clientEmpreinte) return refus(CHANGEE);
  if (manquesOrganisme(reglages.organisme).length) return refus("L’identité de l’organisme est incomplète. Complétez-la dans Réglages, onglet Organisme.");
  const client = {
    nom: d.signataireNom,
    qualite: d.signataireQualite,
    email: d.signataireEmail,
    trace: d.clientTrace,
    le: d.clientSigneLe,
    ip: d.clientIp,
    userAgent: d.clientUserAgent,
  };
  const intact =
    empreinteFichier(d.original) === d.originalEmpreinte &&
    empreinteSignature({ role: "client", originalEmpreinte: d.originalEmpreinte, ...client }) === d.clientEmpreinte;
  if (!intact) {
    console.error(`[qualiopi] document ou signature altéré, contreseing refusé (${d.id})`);
    return refus("Le document gardé ne correspond plus à celui qui a été signé. Annulez cette demande et renvoyez-en une.");
  }
  const organisme = { nom: a.nom, qualite: a.qualite, email: par.email, trace: a.trace, le: new Date(), ip: a.ip, userAgent: a.userAgent };
  const empreinte = empreinteSignature({ role: "organisme", originalEmpreinte: d.originalEmpreinte, ...organisme });
  const signe = await pdfSigne(
    d.original,
    {
      id: d.id,
      modele: d.modele === "contrat" ? "contrat" : "convention",
      fichier: d.fichier,
      originalEmpreinte: d.originalEmpreinte,
      envoyeLe: d.envoyeLe,
      consulteLe: d.consulteLe,
      client: { ...client, empreinte: d.clientEmpreinte },
      organisme: { ...organisme, empreinte },
    },
    reglages.organisme,
  );
  const { count } = await prisma.signatureConvention.updateMany({
    where: { id: d.id, active: true, statut: "SIGNEE_CLIENT" },
    data: {
      statut: "COMPLETE",
      organismeNom: a.nom,
      organismeQualite: a.qualite,
      organismeTrace: a.trace,
      organismeSigneLe: organisme.le,
      organismeIp: a.ip,
      organismeUserAgent: a.userAgent,
      organismeEmpreinte: empreinte,
      organismeParId: par.id,
      signe: new Uint8Array(signe),
      signeEmpreinte: empreinteFichier(signe),
    },
  });
  if (!count) return refus(CHANGEE);
  // Le document est signé : un e-mail retenu ou refusé ne le défait pas, l'écran le dit
  const remise = await prisma.signatureConvention
    .findUniqueOrThrow({ where: { id: d.id }, select: { ...LEGER, ...contexteEmail } })
    .then((demande) => envoyer(demande, "signe", par.email))
    .catch((e: unknown) => {
      console.error(`[qualiopi] exemplaire signé non remis (${d.id})`, e);
      return refus("");
    });
  return { ok: true, email: d.signataireEmail, remis: remise.ok };
}

// ---------- Signataire, par son lien ----------

const demandeLue = (id: string) => prisma.signatureConvention.findUnique({ where: { id }, select: { ...LEGER, ...contexteEmail } });

export async function demandeParLien(id: string) {
  const [d, { organisme }] = await Promise.all([demandeLue(id), lireReglagesQualiopi()]);
  return d ? { ...d, organisme: organisme.raisonSociale } : null;
}

export async function signerParLeClient(
  a: { id: string; nom: string; qualite: string | null; trace: string } & Origine,
): Promise<{ ok: true; le: Date } | Refus> {
  if (!traceSuffisant(a.trace)) return refus(TRACE);
  const d = await prisma.signatureConvention.findUnique({ where: { id: a.id }, select: { ...LEGER, originalEmpreinte: true, ...contexteEmail } });
  if (!d || d.statut !== "ENVOYEE") return refus(CHANGEE);
  if (d.inscription.statut === "ABANDON") return refus("Cette inscription est interrompue. Contactez votre organisme de formation.");
  if (!d.consulteLe) return refus("Ouvrez d’abord le document pour le lire.");
  const le = new Date();
  const { count } = await prisma.signatureConvention.updateMany({
    where: { id: a.id, active: true, statut: "ENVOYEE" },
    data: {
      statut: "SIGNEE_CLIENT",
      signataireNom: a.nom,
      signataireQualite: a.qualite,
      clientTrace: a.trace,
      clientSigneLe: le,
      clientIp: a.ip,
      clientUserAgent: a.userAgent,
      clientEmpreinte: empreinteSignature({ role: "client", originalEmpreinte: d.originalEmpreinte, email: d.signataireEmail, ...a, le }),
    },
  });
  return count ? { ok: true, le } : refus(CHANGEE);
}

// Prévient l'adresse de contact qu'il reste à signer pour l'organisme. Appelée après la réponse.
export async function prevenirOrganisme(id: string) {
  const d = await demandeLue(id);
  if (!d) return;
  const contrat = d.modele === "contrat";
  const { session, user, sessionId } = d.inscription;
  await alerterAdmin(
    `convention-signee/${id}`,
    emailAlerteAdmin({
      sujet: `${contrat ? "contrat" : "convention"} à contresigner`,
      resume: `${d.signataireNom} a signé ${contrat ? "le contrat" : "la convention"} de formation de ${user.name}.`,
      faits: [
        ["Session", session.nom],
        ["Formation", session.formation.titre],
      ],
      aFaire: "ouvrez la fiche du stagiaire et signez pour l’organisme.",
      lien: { libelle: "Ouvrir la fiche", url: adresseDuSite(`/admin/sessions/${sessionId}?inscription=${d.inscriptionId}`) },
    }),
  );
}

// PDF du lien : l'exemplaire signé s'il existe, sinon l'original. La première ouverture par le signataire est datée.
// Annulée, une demande ne donne plus que l'exemplaire signé des deux parties : le signataire garde le sien.
export async function pdfParLien(id: string) {
  const d = await prisma.signatureConvention.findFirst({
    where: { id, OR: [{ active: true }, { signe: { not: null } }] },
    select: { fichier: true, original: true, signe: true, consulteLe: true },
  });
  if (!d) return null;
  if (!d.consulteLe) await prisma.signatureConvention.updateMany({ where: { id, consulteLe: null }, data: { consulteLe: new Date() } });
  return { fichier: nomDuFichier(d), buffer: Buffer.from(d.signe ?? d.original) };
}

// ---------- Documents de l'administration et du dossier d'audit ----------

const nomDuFichier = (d: { fichier: string; signe: Uint8Array | null }) => (d.signe ? d.fichier.replace(/\.pdf$/, "-signe.pdf") : d.fichier);

export async function documentEnSignature(inscriptionId: string) {
  const d = await prisma.signatureConvention.findFirst({
    where: { inscriptionId, active: true },
    select: { modele: true, fichier: true, original: true, signe: true },
  });
  return d ? { modele: d.modele, fichier: nomDuFichier(d), buffer: Buffer.from(d.signe ?? d.original) } : null;
}

// Exemplaires signés puis remplacés, pour le dossier d'audit
export async function documentsRemplaces(inscriptionId: string) {
  const liste = await prisma.signatureConvention.findMany({
    where: { inscriptionId, active: null, signe: { not: null } },
    orderBy: { createdAt: "asc" },
    select: { fichier: true, signe: true },
  });
  return liste.map((d, i) => ({ fichier: d.fichier.replace(/\.pdf$/, `-signe-remplace-${i + 1}.pdf`), buffer: Buffer.from(d.signe ?? []) }));
}
