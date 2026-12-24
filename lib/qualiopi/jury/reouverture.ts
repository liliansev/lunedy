import "server-only";
import { prisma } from "@/lib/db";
import { ACTIVITE_JURY } from "@/lib/qualiopi/jury/activites";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { FINE } from "@/lib/typographie";

// Réouverture d'une grille signée par l'administration (pack Qualiopi, épreuves de certification avec jury), motif
// obligatoire. Le gel est levé (`figeLe`, résultat dénormalisé et `contenuEmpreinte` remis à vide), toutes les
// signatures sont effacées (jurés et candidat : chacun devra signer de nouveau), les notes et la synthèse restent pour
// être corrigées. Les anciennes empreintes, le motif et l'auteur sont écrits dans une `Activite`
// `qualiopi.jury.rouverte` sur le compte du candidat : la trace de ce qui avait été signé reste, jamais le tracé.
// Sous le verrou du passage (`jury:<id>`, le même que la notation et la signature) : une signature en cours attend la
// fin de la réouverture, ou la réouverture attend la signature.

export async function rouvrirPassage({
  passageId,
  motif,
  par,
  parId,
  maintenant = new Date(),
}: {
  passageId: string;
  motif: string;
  // Adresse de l'admin (journal), et son compte
  par: string;
  parId: string;
  maintenant?: Date;
}): Promise<Resultat<{ signaturesEffacees: number }>> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`jury:${passageId}`}))`;
    const p = await tx.passageEpreuve.findUnique({
      where: { id: passageId },
      select: {
        debut: true,
        figeLe: true,
        contenuEmpreinte: true,
        scoreTotal: true,
        scoreMax: true,
        competencesValidees: true,
        competencesTotal: true,
        decision: true,
        candidatSigneLe: true,
        candidatEmpreinte: true,
        epreuveId: true,
        epreuve: { select: { sessionId: true } },
        inscription: { select: { userId: true } },
        jures: { where: { signeLe: { not: null } }, select: { userId: true, nomSigne: true, signeLe: true, empreinte: true } },
      },
    });
    if (!p) return { ok: false, erreur: "Ce passage n’existe plus. Rechargez la page." };
    if (!p.figeLe) return { ok: false, erreur: `Cette grille n’est pas signée${FINE}: elle est déjà ouverte.` };

    // Statut d'après l'horaire : passé si l'épreuve a eu lieu, sinon planifié (ou à planifier sans horaire)
    const statut = p.debut ? (p.debut <= maintenant ? "PASSE" : "PLANIFIE") : "A_PLANIFIER";
    await tx.passageEpreuve.update({
      where: { id: passageId },
      data: {
        statut,
        figeLe: null,
        contenuEmpreinte: null,
        scoreTotal: null,
        scoreMax: null,
        competencesValidees: null,
        competencesTotal: null,
        decision: null,
        candidatTrace: null,
        candidatIp: null,
        candidatUserAgent: null,
        candidatEmpreinte: null,
        candidatSigneLe: null,
      },
    });
    const { count: juresEffaces } = await tx.passageJure.updateMany({
      where: { passageId, signeLe: { not: null } },
      data: { nomSigne: null, trace: null, ip: null, userAgent: null, empreinte: null, signeLe: null },
    });

    await tx.activite.create({
      data: {
        userId: p.inscription.userId,
        type: ACTIVITE_JURY.rouverte,
        details: {
          passageId,
          epreuveId: p.epreuveId,
          sessionId: p.epreuve.sessionId,
          motif,
          par,
          parId,
          // Ce qui avait été signé : date du gel, empreinte du contenu, résultat, et l'empreinte de chaque signature
          figeLe: p.figeLe.toISOString(),
          contenuEmpreinte: p.contenuEmpreinte,
          resultat: {
            scoreTotal: p.scoreTotal,
            scoreMax: p.scoreMax,
            competencesValidees: p.competencesValidees,
            competencesTotal: p.competencesTotal,
            decision: p.decision,
          },
          signatures: [
            ...p.jures.map((j) => ({ role: "jure", userId: j.userId, nom: j.nomSigne, signeLe: j.signeLe?.toISOString() ?? null, empreinte: j.empreinte })),
            ...(p.candidatSigneLe
              ? [{ role: "candidat", userId: p.inscription.userId, nom: null, signeLe: p.candidatSigneLe.toISOString(), empreinte: p.candidatEmpreinte }]
              : []),
          ],
        },
      },
    });
    return { ok: true, donnees: { signaturesEffacees: juresEffaces + (p.candidatSigneLe ? 1 : 0) } };
  });
}
