import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { peutSigner, texteOuNull } from "@/components/jury/regles";
import { prisma } from "@/lib/db";
import { traceSuffisant } from "@/lib/qualiopi/emargement-regles";
import { ACTIVITE_JURY } from "@/lib/qualiopi/jury/activites";
import { calculerGrille, dansEchelle, estValeurNote, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { empreinteContenu, empreinteSignatureJury } from "@/lib/qualiopi/jury/empreintes";
import { baremeInstantane } from "@/lib/qualiopi/jury/instantane";
import { assurerInstantane } from "@/lib/qualiopi/jury/instantane-ecriture";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { FINE } from "@/lib/typographie";
import type { InstantaneGrille } from "@/lib/validations/jury";

export { peutSigner };

// Notation d'un passage par ses jurés (espace /jury) : note de chaque critère, observation, synthèse, absence du
// candidat, signature. L'appelant a vérifié que le compte est juré de ce passage (exigerJure, passagePourJure) et validé
// l'entrée par Zod.
// Concurrence (deux jurés sur la même grille, ou un juré qui signe pendant qu'un autre note) :
// - chaque écriture se fait dans une transaction qui prend d'abord le verrou consultatif du passage
//   (`jury:<passageId>`) : notes, synthèse, absence, gel et signature d'un même passage passent l'un après l'autre ;
// - chaque critère a sa version (NotePassage.version) et la synthèse la sienne (syntheseVersion) : l'écriture n'a lieu
//   que si la version reçue est encore la bonne, sinon la valeur du serveur revient (« conflit ») et l'écran l'adopte ;
// - la première signature fige la grille (figeLe, résultat, empreinte du contenu) : toute écriture de note ensuite est
//   refusée (« fige »), les autres jurés ne peuvent plus que signer.
// Aucune fonction appelée dans ces transactions n'en ouvre une autre (assurerInstantane reçoit `tx`).

export type NoteLue = {
  critereId: string;
  valeur: ValeurNote | null;
  observation: string | null;
  version: number;
  parId: string | null;
  parNom: string | null;
  majLe: Date;
};
export type ResultatNote =
  | { ok: true; version: number; majLe: string }
  // La valeur du serveur, à adopter côté client
  | { ok: false; code: "conflit"; courant: NoteLue }
  | { ok: false; code: "fige" | "introuvable" | "critere_inconnu" | "statut"; erreur: string };

// Identifiant de la synthèse dans un conflit (NoteLue.critereId) : la synthèse n'est pas un critère
export const CLE_SYNTHESE = "synthese";

// Absence du candidat notée par un juré (sur le compte du candidat, comme la réouverture). Hors de ACTIVITE_JURY
// (lib/qualiopi/jury/activites.ts, contrat partagé) : ces deux types ne servent qu'ici et à la lecture de la fiche.
export const ACTIVITE_ABSENCE = { marquee: "qualiopi.jury.absent", annulee: "qualiopi.jury.absence_annulee" } as const;

const FIGE = { ok: false as const, code: "fige" as const, erreur: `Grille signée${FINE}: les notes ne se modifient plus. Rechargez la page.` };
const INTROUVABLE = { ok: false as const, code: "introuvable" as const, erreur: "Ce passage n’existe plus. Rechargez la page." };
const CRITERE_INCONNU = { ok: false as const, code: "critere_inconnu" as const, erreur: "La grille a changé depuis l’ouverture de la page. Rechargez-la." };
const ABSENT = { ok: false as const, code: "statut" as const, erreur: `Candidat marqué absent${FINE}: la grille ne se note pas.` };

const SELECTION_NOTE = { valeur: true, observation: true, version: true, updatedAt: true, parId: true, par: { select: { name: true } } } as const;
type NoteSelectionnee = {
  valeur: number | null;
  observation: string | null;
  version: number;
  updatedAt: Date;
  parId: string | null;
  par: { name: string } | null;
};

const verrouiller = (tx: Prisma.TransactionClient, passageId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`jury:${passageId}`}))`;

const valeurLue = (v: number | null): ValeurNote | null => (estValeurNote(v) ? v : null);

function noteLue(critereId: string, n: NoteSelectionnee | null, maintenant: Date): NoteLue {
  if (!n) return { critereId, valeur: null, observation: null, version: 0, parId: null, parNom: null, majLe: maintenant };
  return {
    critereId,
    valeur: valeurLue(n.valeur),
    observation: n.observation,
    version: n.version,
    parId: n.parId,
    parNom: n.par?.name ?? null,
    majLe: n.updatedAt,
  };
}

const criteresDe = (instantane: InstantaneGrille) => new Set(instantane.competences.flatMap((c) => c.criteres.map((cr) => cr.id)));

// Note (sur l'échelle de la grille, ou rien) et observation d'un critère. `valeur` ou `observation` absent : inchangé. `versionAttendue` :
// la version que l'écran connaît (0 : pas encore de note). La première note d'un passage de l'épreuve pose l'instantané
// de la grille (assurerInstantane) : le critère doit y exister.
export async function noterCritere(a: {
  passageId: string;
  critereId: string;
  valeur?: ValeurNote | null;
  observation?: string | null;
  versionAttendue: number;
  utilisateur: { id: string; nom: string };
}): Promise<ResultatNote> {
  const maintenant = new Date();
  const cle = { passageId_critereId: { passageId: a.passageId, critereId: a.critereId } };
  const champs = {
    ...(a.valeur !== undefined ? { valeur: a.valeur } : {}),
    ...(a.observation !== undefined ? { observation: texteOuNull(a.observation) } : {}),
  };
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatNote> => {
      await verrouiller(tx, a.passageId);
      const passage = await tx.passageEpreuve.findUnique({ where: { id: a.passageId }, select: { epreuveId: true, figeLe: true, statut: true } });
      if (!passage) return INTROUVABLE;
      if (passage.figeLe) return FIGE;
      if (passage.statut === "ABSENT") return ABSENT;
      const instantane = await assurerInstantane(tx, passage.epreuveId, maintenant);
      if (!criteresDe(instantane).has(a.critereId)) return CRITERE_INCONNU;
      if (a.valeur != null && !dansEchelle(a.valeur, instantane.echelle)) return CRITERE_INCONNU;

      const courante = await tx.notePassage.findUnique({ where: cle, select: SELECTION_NOTE });
      if ((courante?.version ?? 0) !== a.versionAttendue) return { ok: false, code: "conflit", courant: noteLue(a.critereId, courante, maintenant) };

      if (!courante) {
        const creee = await tx.notePassage.create({
          data: { passageId: a.passageId, critereId: a.critereId, valeur: null, observation: null, ...champs, version: 1, parId: a.utilisateur.id },
          select: { version: true, updatedAt: true },
        });
        return { ok: true, version: creee.version, majLe: creee.updatedAt.toISOString() };
      }
      // Comparaison de version jusque dans l'écriture : sous le verrou elle ne peut pas échouer, sauf écriture hors verrou
      const { count } = await tx.notePassage.updateMany({
        where: { passageId: a.passageId, critereId: a.critereId, version: a.versionAttendue },
        data: { ...champs, version: { increment: 1 }, parId: a.utilisateur.id },
      });
      const relue = await tx.notePassage.findUnique({ where: cle, select: SELECTION_NOTE });
      if (!count || !relue) return { ok: false, code: "conflit", courant: noteLue(a.critereId, relue, maintenant) };
      return { ok: true, version: relue.version, majLe: relue.updatedAt.toISOString() };
    });
  } catch (erreur) {
    // Deux premières notes du même critère hors verrou : la seconde perd, l'écran adopte la première
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      const relue = await prisma.notePassage.findUnique({ where: cle, select: SELECTION_NOTE });
      return { ok: false, code: "conflit", courant: noteLue(a.critereId, relue, maintenant) };
    }
    throw erreur;
  }
}

// Synthèse du jury (points forts, axes de progrès), avec sa propre version. Le conflit rend le texte du serveur sous
// CLE_SYNTHESE (l'auteur n'est pas suivi : parNom vide).
export async function enregistrerSynthese(a: {
  passageId: string;
  texte: string;
  versionAttendue: number;
  utilisateur: { id: string; nom: string };
}): Promise<ResultatNote> {
  return prisma.$transaction(async (tx): Promise<ResultatNote> => {
    await verrouiller(tx, a.passageId);
    const passage = await tx.passageEpreuve.findUnique({
      where: { id: a.passageId },
      select: { figeLe: true, statut: true, synthese: true, syntheseVersion: true, updatedAt: true },
    });
    if (!passage) return INTROUVABLE;
    if (passage.figeLe) return FIGE;
    if (passage.statut === "ABSENT") return ABSENT;
    const courant = (): NoteLue => ({
      critereId: CLE_SYNTHESE,
      valeur: null,
      observation: passage.synthese,
      version: passage.syntheseVersion,
      parId: null,
      parNom: null,
      majLe: passage.updatedAt,
    });
    if (passage.syntheseVersion !== a.versionAttendue) return { ok: false, code: "conflit", courant: courant() };
    const { count } = await tx.passageEpreuve.updateMany({
      where: { id: a.passageId, syntheseVersion: a.versionAttendue, figeLe: null },
      data: { synthese: texteOuNull(a.texte), syntheseVersion: { increment: 1 } },
    });
    if (!count) return { ok: false, code: "conflit", courant: courant() };
    const relu = await tx.passageEpreuve.findUnique({ where: { id: a.passageId }, select: { syntheseVersion: true, updatedAt: true } });
    return { ok: true, version: relu?.syntheseVersion ?? a.versionAttendue + 1, majLe: (relu?.updatedAt ?? new Date()).toISOString() };
  });
}

// Candidat absent : la grille ne se note plus et ne se signe pas (les notes déjà posées restent, sans effet). Refusé sur
// une grille figée. Journalisé sur le compte du candidat.
export async function marquerAbsent(a: { passageId: string; utilisateur: { id: string; nom: string } }): Promise<Resultat> {
  return prisma.$transaction(async (tx): Promise<Resultat> => {
    await verrouiller(tx, a.passageId);
    const passage = await tx.passageEpreuve.findUnique({
      where: { id: a.passageId },
      select: { figeLe: true, statut: true, inscription: { select: { userId: true } } },
    });
    if (!passage) return { ok: false, erreur: INTROUVABLE.erreur };
    if (passage.figeLe) return { ok: false, erreur: `Grille déjà signée${FINE}: l’absence ne se note plus.` };
    if (passage.statut === "ABSENT") return { ok: true, donnees: null };
    await tx.passageEpreuve.update({ where: { id: a.passageId }, data: { statut: "ABSENT" } });
    await tx.activite.create({
      data: {
        userId: passage.inscription.userId,
        type: ACTIVITE_ABSENCE.marquee,
        details: { passageId: a.passageId, statutAvant: passage.statut, par: a.utilisateur.nom, parId: a.utilisateur.id },
      },
    });
    return { ok: true, donnees: null };
  });
}

// Absence notée par erreur : le passage redevient planifié (ou à planifier s'il n'a pas de date)
export async function annulerAbsence(a: { passageId: string; utilisateur: { id: string; nom: string } }): Promise<Resultat> {
  return prisma.$transaction(async (tx): Promise<Resultat> => {
    await verrouiller(tx, a.passageId);
    const passage = await tx.passageEpreuve.findUnique({
      where: { id: a.passageId },
      select: { figeLe: true, statut: true, debut: true, inscription: { select: { userId: true } } },
    });
    if (!passage) return { ok: false, erreur: INTROUVABLE.erreur };
    if (passage.figeLe) return { ok: false, erreur: `Grille déjà signée${FINE}: le statut ne change plus.` };
    if (passage.statut !== "ABSENT") return { ok: true, donnees: null };
    const statut = passage.debut ? "PLANIFIE" : "A_PLANIFIER";
    await tx.passageEpreuve.update({ where: { id: a.passageId }, data: { statut } });
    await tx.activite.create({
      data: {
        userId: passage.inscription.userId,
        type: ACTIVITE_ABSENCE.annulee,
        details: { passageId: a.passageId, statut, par: a.utilisateur.nom, parId: a.utilisateur.id },
      },
    });
    return { ok: true, donnees: null };
  });
}

// Signature d'un juré. La première fige la grille : elle exige tous les critères notés, calcule le résultat
// (calculerGrille sur l'instantané), le pose sur le passage avec l'empreinte du contenu (empreinteContenu) et passe le
// passage à PASSE. Les suivantes ajoutent seulement leur signature, sur le même contenu. Chaque signature scelle le
// contenu signé (empreinteSignatureJury) et laisse une activité sur le compte du juré (preuve pour l'audit).
export async function signerCommeJure(a: {
  passageId: string;
  trace: string;
  ip: string | null;
  userAgent: string | null;
  utilisateur: { id: string; nom: string };
}): Promise<{ ok: true; signeLe: string; fige: boolean } | { ok: false; erreur: string }> {
  if (!traceSuffisant(a.trace)) return { ok: false, erreur: "Signez dans le cadre avec votre signature habituelle." };
  const ip = a.ip?.slice(0, 100) ?? null;
  const userAgent = a.userAgent?.slice(0, 500) ?? null;

  return prisma.$transaction(async (tx) => {
    await verrouiller(tx, a.passageId);
    const passage = await tx.passageEpreuve.findUnique({
      where: { id: a.passageId },
      select: {
        epreuveId: true,
        statut: true,
        figeLe: true,
        synthese: true,
        contenuEmpreinte: true,
        jures: { where: { userId: a.utilisateur.id }, select: { signeLe: true } },
      },
    });
    if (!passage) return { ok: false as const, erreur: INTROUVABLE.erreur };
    const jure = passage.jures[0];
    if (!jure) return { ok: false as const, erreur: "Vous n’êtes plus juré de ce passage. Rechargez la page." };
    if (jure.signeLe) return { ok: false as const, erreur: "Vous avez déjà signé cette grille." };
    if (passage.statut === "ABSENT") return { ok: false as const, erreur: ABSENT.erreur };

    const signeLe = new Date();
    let contenuEmpreinte = passage.contenuEmpreinte;
    let resultat: { scoreTotal: number; scoreMax: number; decision: "VALIDE" | "NON_VALIDE" } | null = null;
    const fige = passage.figeLe === null;

    if (fige) {
      const instantane = await assurerInstantane(tx, passage.epreuveId, signeLe);
      const ids = criteresDe(instantane);
      const notes = (await tx.notePassage.findMany({ where: { passageId: a.passageId }, select: { critereId: true, valeur: true, observation: true } }))
        .filter((n) => ids.has(n.critereId))
        .map((n) => ({ critereId: n.critereId, valeur: valeurLue(n.valeur), observation: n.observation }));
      const r = calculerGrille(instantane.competences, Object.fromEntries(notes.map((n) => [n.critereId, n.valeur])), baremeInstantane(instantane));
      const verdict = peutSigner(r, passage.statut);
      if (!verdict.ok) return { ok: false as const, erreur: `${verdict.raison}.` };
      if (!r.decision) return { ok: false as const, erreur: "La grille n’est pas complète." };
      const gele = {
        scoreTotal: r.scoreTotal,
        scoreMax: r.scoreMax,
        competencesValidees: r.competencesValidees,
        competencesTotal: r.competencesTotal,
        decision: r.decision,
      };
      contenuEmpreinte = empreinteContenu({ passageId: a.passageId, instantane, notes, synthese: passage.synthese, resultat: gele });
      const { count } = await tx.passageEpreuve.updateMany({
        where: { id: a.passageId, figeLe: null },
        data: { figeLe: signeLe, contenuEmpreinte, ...gele, statut: "PASSE" },
      });
      // Sous le verrou, figeLe ne peut pas avoir changé depuis la lecture : levée par prudence, rien n'est écrit
      if (!count) throw new Error(`[jury] gel concurrent hors verrou (passage ${a.passageId})`);
      resultat = { scoreTotal: gele.scoreTotal, scoreMax: gele.scoreMax, decision: gele.decision };
    }
    if (!contenuEmpreinte) {
      console.error(`[jury] grille figée sans empreinte de contenu (passage ${a.passageId})`);
      return { ok: false as const, erreur: "Cette grille ne peut pas être signée en l’état. Prévenez l’organisme." };
    }

    const empreinte = empreinteSignatureJury({
      passageId: a.passageId,
      role: "jure",
      userId: a.utilisateur.id,
      trace: a.trace,
      signeLe,
      ip,
      userAgent,
      contenuEmpreinte,
    });
    const { count } = await tx.passageJure.updateMany({
      where: { passageId: a.passageId, userId: a.utilisateur.id, signeLe: null },
      data: { nomSigne: a.utilisateur.nom, trace: a.trace, ip, userAgent, empreinte, signeLe },
    });
    // Impossible sous le verrou (signature vérifiée absente plus haut) ; levée, elle annule aussi le gel : jamais une
    // grille figée sans la signature qui l'a figée
    if (!count) throw new Error(`[jury] signature du juré non écrite (passage ${a.passageId})`);
    await tx.activite.create({
      data: {
        userId: a.utilisateur.id,
        type: ACTIVITE_JURY.signeJure,
        details: { passageId: a.passageId, nom: a.utilisateur.nom, empreinte, contenuEmpreinte, fige, ...(resultat ?? {}) },
      },
    });
    return { ok: true as const, signeLe: signeLe.toISOString(), fige };
  });
}
