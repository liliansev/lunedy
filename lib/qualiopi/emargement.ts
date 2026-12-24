import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

// Émargement électronique d'un créneau (demi-journée en salle ou classe virtuelle) par le stagiaire : signature simple
// (tracé en chemin SVG dans un cadre de 600 × 200), datée, avec l'adresse IP et le navigateur, et une empreinte SHA-256
// de ces données qui rend toute retouche visible. Fenêtre de signature : de 15 minutes avant le début du créneau jusqu'à
// 30 minutes après sa fin (revue du 2026-11-14 : un absent ne signe pas le soir depuis chez lui). Un tracé trop simple
// (point, trait seul) est refusé.

const AVANCE_MS = 15 * 60_000;
const MARGE_FIN_MS = 30 * 60_000;

export type EtatCreneau = "signe" | "a_signer" | "a_venir" | "manque";

// Bornes de la fenêtre de signature d'un créneau
export function fenetreSignature(creneau: { debut: Date; fin: Date }) {
  return { ouvre: new Date(creneau.debut.getTime() - AVANCE_MS), ferme: new Date(creneau.fin.getTime() + MARGE_FIN_MS) };
}

// Tracé assez riche pour valoir signature : au moins 8 points, sur au moins 60 × 20 du cadre de 600 × 200
export function traceSuffisant(trace: string) {
  const nombres = (trace.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (nombres.length < 16) return false;
  const xs = nombres.filter((_, i) => i % 2 === 0);
  const ys = nombres.filter((_, i) => i % 2 === 1);
  return Math.max(...xs) - Math.min(...xs) >= 60 && Math.max(...ys) - Math.min(...ys) >= 20;
}

export function creneauOuvert(creneau: { debut: Date; fin: Date }, maintenant = new Date()) {
  const { ouvre, ferme } = fenetreSignature(creneau);
  return maintenant >= ouvre && maintenant <= ferme;
}

export function etatCreneau(creneau: { debut: Date; fin: Date }, signe: boolean, maintenant = new Date()): EtatCreneau {
  if (signe) return "signe";
  const { ouvre, ferme } = fenetreSignature(creneau);
  if (maintenant < ouvre) return "a_venir";
  return maintenant <= ferme ? "a_signer" : "manque";
}

// Empreinte de la signature : creneauId|inscriptionId|trace|signeLe ISO|ip|userAgent (vides s'ils manquent)
export function empreinteSignature(d: { creneauId: string; inscriptionId: string; trace: string; signeLe: Date; ip: string | null; userAgent: string | null }) {
  return createHash("sha256")
    .update([d.creneauId, d.inscriptionId, d.trace, d.signeLe.toISOString(), d.ip ?? "", d.userAgent ?? ""].join("|"))
    .digest("hex");
}

export type ResultatSignature = { ok: true; signeLe: Date } | { ok: false; erreur: string };

// Signe un créneau pour une inscription. L'appelant a vérifié que l'inscription appartient à l'utilisateur et validé le
// tracé (traceSignatureSchema). Refuse un créneau d'une autre session, hors fenêtre, ou déjà signé.
export async function signer({
  creneauId,
  inscriptionId,
  trace,
  ip,
  userAgent,
}: {
  creneauId: string;
  inscriptionId: string;
  trace: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<ResultatSignature> {
  const [creneau, inscription] = await Promise.all([
    prisma.creneauEmargement.findUnique({ where: { id: creneauId }, select: { id: true, sessionId: true, debut: true, fin: true, intitule: true } }),
    prisma.inscription.findUnique({ where: { id: inscriptionId }, select: { id: true, userId: true, sessionId: true, statut: true } }),
  ]);
  if (!creneau || !inscription || creneau.sessionId !== inscription.sessionId) return { ok: false, erreur: "Ce créneau n’est pas dans votre session." };
  if (inscription.statut === "ABANDON") return { ok: false, erreur: "Votre inscription est close : ce créneau ne se signe plus." };
  const signeLe = new Date();
  const etat = etatCreneau(creneau, false, signeLe);
  if (etat === "a_venir") return { ok: false, erreur: "La signature de ce créneau n’est pas encore ouverte." };
  if (etat === "manque") return { ok: false, erreur: "La signature de ce créneau est close : elle ferme 30 minutes après la fin." };
  if (!traceSuffisant(trace)) return { ok: false, erreur: "Signez dans le cadre avec votre signature habituelle." };
  const ipCourte = ip?.slice(0, 100) ?? null;
  const navigateur = userAgent?.slice(0, 500) ?? null;
  const empreinte = empreinteSignature({ creneauId, inscriptionId, trace, signeLe, ip: ipCourte, userAgent: navigateur });
  try {
    await prisma.$transaction([
      prisma.signatureEmargement.create({ data: { creneauId, inscriptionId, trace, ip: ipCourte, userAgent: navigateur, empreinte, signeLe } }),
      prisma.activite.create({
        data: {
          userId: inscription.userId,
          type: "qualiopi.emargement",
          details: { creneauId, inscriptionId, sessionId: creneau.sessionId, debut: creneau.debut.toISOString(), empreinte },
        },
      }),
    ]);
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return { ok: false, erreur: "Vous avez déjà signé ce créneau." };
    throw erreur;
  }
  return { ok: true, signeLe };
}
