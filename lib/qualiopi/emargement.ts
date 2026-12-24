import "server-only";
import { createHash } from "node:crypto";
import { type ModeSignature, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { type EtatAbsence, memeNom, raisonNonAttendu, refusFenetre, traceSuffisant } from "@/lib/qualiopi/emargement-regles";
import { lireFenetreEmargement } from "@/lib/qualiopi/organisme";

// Émargement électronique d'un créneau (demi-journée en salle ou classe virtuelle), par chaque stagiaire et chaque
// formateur : signature simple (tracé en chemin SVG dans un cadre de 600 × 200), datée, avec l'adresse IP et le
// navigateur, et une empreinte SHA-256 de ces données qui rend toute retouche visible. La fenêtre de signature se règle
// par organisme (lib/qualiopi/emargement-regles.ts). Un tracé trop simple (point, trait seul) est refusé.
// Absences : notées par l'équipe ou le formateur, effacées par une signature.

const TRACE_REFUSE = "Signez dans le cadre avec votre signature habituelle.";
const CRENEAU_ABSENT = "Ce créneau n’existe plus. Rechargez la page.";

export type OrigineSignature = { ip: string | null; userAgent: string | null };
const bornerOrigine = (o: OrigineSignature) => ({ ip: o.ip?.slice(0, 100) ?? null, userAgent: o.userAgent?.slice(0, 500) ?? null });

const sha256 = (parties: string[]) => createHash("sha256").update(parties.join("|")).digest("hex");

// Empreinte d'un stagiaire : creneauId|inscriptionId|trace|signeLe ISO|ip|userAgent (vides s'ils manquent), plus « LIEN »
// pour une signature sans compte (la formule des signatures par compte ne change pas : les anciennes se vérifient encore)
export function empreinteSignature(d: { creneauId: string; inscriptionId: string; trace: string; signeLe: Date; mode?: ModeSignature } & OrigineSignature) {
  return sha256([d.creneauId, d.inscriptionId, d.trace, d.signeLe.toISOString(), d.ip ?? "", d.userAgent ?? "", ...(d.mode === "LIEN" ? ["LIEN"] : [])]);
}

// Empreinte d'un formateur : formateur|creneauId|userId|nom|trace|signeLe ISO|ip|userAgent|saisieParId
export function empreinteFormateur(
  d: { creneauId: string; userId: string | null; nomSigne: string; trace: string; signeLe: Date; saisieParId: string | null } & OrigineSignature,
) {
  return sha256(["formateur", d.creneauId, d.userId ?? "", d.nomSigne, d.trace, d.signeLe.toISOString(), d.ip ?? "", d.userAgent ?? "", d.saisieParId ?? ""]);
}

export type ResultatSignature = { ok: true; signeLe: Date } | { ok: false; erreur: string };

// Signe un créneau pour une inscription. L'appelant a vérifié que l'inscription appartient à l'utilisateur (mode COMPTE)
// ou que le lien du créneau est bon (mode LIEN), et validé le tracé (traceSignatureSchema). Refuse un créneau d'une autre
// session, hors fenêtre, ou déjà signé.
export async function signer({
  creneauId,
  inscriptionId,
  trace,
  mode = "COMPTE",
  ...origine
}: { creneauId: string; inscriptionId: string; trace: string; mode?: ModeSignature } & OrigineSignature): Promise<ResultatSignature> {
  const [creneau, inscription, fenetre] = await Promise.all([
    prisma.creneauEmargement.findUnique({ where: { id: creneauId }, select: { id: true, sessionId: true, debut: true, fin: true } }),
    prisma.inscription.findUnique({
      where: { id: inscriptionId },
      select: { id: true, userId: true, sessionId: true, statut: true, entreeLe: true, sortieLe: true },
    }),
    lireFenetreEmargement(),
  ]);
  if (!creneau || !inscription || creneau.sessionId !== inscription.sessionId) return { ok: false, erreur: "Ce créneau n’est pas dans votre session." };
  if (inscription.statut === "ABANDON") return { ok: false, erreur: "Votre inscription est close : ce créneau ne se signe plus." };
  if (raisonNonAttendu(inscription, creneau)) return { ok: false, erreur: "Cette séance n’est pas dans vos dates de formation. Contactez votre organisme." };
  const signeLe = new Date();
  const refus = refusFenetre(creneau, fenetre, signeLe);
  if (refus) return { ok: false, erreur: refus };
  if (!traceSuffisant(trace)) return { ok: false, erreur: TRACE_REFUSE };
  const donnees = { creneauId, inscriptionId, trace, signeLe, mode, ...bornerOrigine(origine) };
  const empreinte = empreinteSignature(donnees);
  try {
    // La signature d'abord : sa clé étrangère retient le créneau, qu'une saisie d'absences verrouille (noterAbsences).
    // Une absence notée juste avant est donc visible de la suppression qui suit.
    await prisma.$transaction([
      prisma.signatureEmargement.create({ data: { ...donnees, empreinte } }),
      prisma.absenceCreneau.deleteMany({ where: { creneauId, inscriptionId } }),
      prisma.activite.create({
        data: {
          userId: inscription.userId,
          type: "qualiopi.emargement",
          details: { creneauId, inscriptionId, sessionId: creneau.sessionId, debut: creneau.debut.toISOString(), mode, empreinte },
        },
      }),
    ]);
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return { ok: false, erreur: "Vous avez déjà signé ce créneau." };
    throw erreur;
  }
  return { ok: true, signeLe };
}

// Verrouille un créneau jusqu'à la fin de la transaction ; faux s'il n'existe plus
async function verrouillerCreneau(tx: Prisma.TransactionClient, creneauId: string) {
  const lignes = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CreneauEmargement" WHERE "id" = ${creneauId} FOR UPDATE`;
  return lignes.length > 0;
}

export const ACTIVITE_SIGNATURE_FORMATEUR = "qualiopi.emargement.formateur";

// Signature d'un formateur sur un créneau : une par formateur, jamais réécrite. `userId` vide : intervenant sans compte,
// reconnu à son nom. `saisieParId` : l'admin qui a recueilli la signature. Les droits et la fenêtre se vérifient avant.
// Journalisée sur la fiche du formateur, ou de l'admin qui l'a recueillie (preuve pour l'audit).
export async function enregistrerSignatureFormateur({
  creneauId,
  userId,
  nomSigne,
  trace,
  saisieParId,
  ...origine
}: {
  creneauId: string;
  userId: string | null;
  nomSigne: string;
  trace: string;
  saisieParId: string | null;
} & OrigineSignature): Promise<ResultatSignature> {
  if (!traceSuffisant(trace)) return { ok: false, erreur: TRACE_REFUSE };
  const signeLe = new Date();
  const donnees = { creneauId, userId, nomSigne, trace, signeLe, saisieParId, ...bornerOrigine(origine) };
  const empreinte = empreinteFormateur(donnees);
  return prisma.$transaction(async (tx) => {
    if (!(await verrouillerCreneau(tx, creneauId))) return { ok: false as const, erreur: CRENEAU_ABSENT };
    const creneau = await tx.creneauEmargement.findUniqueOrThrow({
      where: { id: creneauId },
      select: { sessionId: true, debut: true, signaturesFormateur: { select: { userId: true, nomSigne: true } } },
    });
    const deja = creneau.signaturesFormateur.some((s) => (userId && s.userId ? s.userId === userId : memeNom(s.nomSigne, nomSigne)));
    if (deja) return { ok: false as const, erreur: `${nomSigne} a déjà signé ce créneau.` };
    await tx.signatureFormateurCreneau.create({ data: { ...donnees, empreinte } });
    const compte = userId ?? saisieParId;
    if (compte)
      await tx.activite.create({
        data: {
          userId: compte,
          type: ACTIVITE_SIGNATURE_FORMATEUR,
          details: { creneauId, sessionId: creneau.sessionId, debut: creneau.debut.toISOString(), nom: nomSigne, saisieParId, empreinte },
        },
      });
    return { ok: true as const, signeLe };
  });
}

export const ACTIVITE_ABSENCE = "qualiopi.absence";

export type SaisieAbsence = { inscriptionId: string; etat: EtatAbsence; motif: string };

// Absences d'un créneau, saisies d'un coup (admin ou formateur de la session). Un stagiaire qui a signé, qui n'est pas
// attendu ou qui n'est pas de la session est ignoré : sa signature a pu arriver pendant la saisie. Rend le nombre
// d'absences écrites ou effacées et les noms ignorés parce qu'ils ont signé.
export async function noterAbsences(sessionId: string, creneauId: string, saisies: SaisieAbsence[], noteParId: string) {
  return prisma.$transaction(async (tx) => {
    if (!(await verrouillerCreneau(tx, creneauId))) return null;
    const creneau = await tx.creneauEmargement.findUniqueOrThrow({
      where: { id: creneauId },
      select: { sessionId: true, debut: true, fin: true, signatures: { select: { inscriptionId: true } }, absences: true },
    });
    if (creneau.sessionId !== sessionId) return null;
    const inscriptions = await tx.inscription.findMany({
      where: { sessionId, id: { in: saisies.map((s) => s.inscriptionId) } },
      select: { id: true, userId: true, entreeLe: true, sortieLe: true, user: { select: { name: true } } },
    });
    const parId = new Map(inscriptions.map((i) => [i.id, i]));
    const signees = new Set(creneau.signatures.map((s) => s.inscriptionId));
    const avant = new Map(creneau.absences.map((a) => [a.inscriptionId, a]));
    const dejaSignes: string[] = [];
    let changees = 0;
    for (const s of saisies) {
      const inscription = parId.get(s.inscriptionId);
      if (!inscription) continue;
      const absence = avant.get(s.inscriptionId);
      if (s.etat === "non_renseignee") {
        if (!absence) continue;
        await tx.absenceCreneau.delete({ where: { creneauId_inscriptionId: { creneauId, inscriptionId: s.inscriptionId } } });
      } else {
        if (signees.has(s.inscriptionId)) {
          dejaSignes.push(inscription.user.name);
          continue;
        }
        if (raisonNonAttendu(inscription, creneau)) continue;
        const donnees = { justifiee: s.etat === "justifiee", motif: s.motif.trim() || null };
        if (absence && absence.justifiee === donnees.justifiee && absence.motif === donnees.motif) continue;
        await tx.absenceCreneau.upsert({
          where: { creneauId_inscriptionId: { creneauId, inscriptionId: s.inscriptionId } },
          create: { creneauId, inscriptionId: s.inscriptionId, noteParId, ...donnees },
          update: { noteParId, noteLe: new Date(), ...donnees },
        });
      }
      changees += 1;
      // Le motif reste hors du journal : il peut toucher à la vie privée et doit disparaître avec l'absence
      await tx.activite.create({
        data: {
          userId: inscription.userId,
          type: ACTIVITE_ABSENCE,
          details: { creneauId, sessionId, inscriptionId: s.inscriptionId, debut: creneau.debut.toISOString(), etat: s.etat, noteParId },
        },
      });
    }
    return { changees, dejaSignes };
  });
}
