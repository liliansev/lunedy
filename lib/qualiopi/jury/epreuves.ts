import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { ModaliteEpreuve, StatutPassage } from "@/generated/prisma/enums";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { ACTIVITE_JURY } from "@/lib/qualiopi/jury/activites";
import { estValeurNote, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { instantaneDepuisGrille, lireAutoEvaluation, lireInstantane, SELECTION_GRILLE_SOURCE } from "@/lib/qualiopi/jury/instantane";
import { attribuerCreneaux, genererCreneaux, type OrdreSerie, type PauseSerie } from "@/lib/qualiopi/jury/planning";
import type { Resultat } from "@/lib/qualiopi/jury/types";
import { FINE } from "@/lib/typographie";
import { type InstantaneGrille } from "@/lib/validations/jury";

// Épreuves de certification d'une session et leur planning (pack Qualiopi, onglet « Jury » de la session) : lectures de
// l'administration et écritures appelées par app/(admin)/admin/jury/actions.ts, qui vérifient l'admin et valident par
// Zod d'abord. Heures de Paris par `dateParis` et `partiesParis` (lib/heure-paris.ts), jamais `setHours`.
// - Une épreuve porte une grille. Tant qu'aucune note n'est posée (instantané vide), grille et durées se changent ; ensuite
//   elles sont figées (tous les candidats sont notés sur la même copie, lib/qualiopi/jury/instantane-ecriture.ts).
// - Un passage gelé (première signature d'un juré, `figeLe`) ne se modifie plus ici : on le rouvre d'abord
//   (lib/qualiopi/jury/reouverture.ts). Chaque écriture le revérifie dans sa clause `where` (course avec une signature).

// Comptes qu'on peut désigner jurés d'un passage (même liste que estRoleJure, lib/session.ts)
const ROLES_JURE = ["ADMIN", "FORMATEUR", "JURY"] as const;
export type RoleJure = (typeof ROLES_JURE)[number];

const GRILLE_SIGNEE = `Cette grille est signée${FINE}: rouvrez-la d’abord pour changer ce passage.`;
const PASSAGE_ABSENT = "Ce passage n’existe plus. Rechargez la page.";
const EPREUVE_ABSENTE = "Cette épreuve n’existe plus. Rechargez la page.";

// ---------- Lectures ----------

const SELECTION_PASSAGE = {
  id: true,
  inscriptionId: true,
  debut: true,
  fin: true,
  statut: true,
  reporteDepuis: true,
  invitationEnvoyeeLe: true,
  livrableRecuLe: true,
  figeLe: true,
  scoreTotal: true,
  scoreMax: true,
  competencesValidees: true,
  competencesTotal: true,
  decision: true,
  candidatSigneLe: true,
  autoEvaluationLe: true,
  createdAt: true,
  inscription: { select: { statut: true, createdAt: true, user: { select: { id: true, name: true, email: true } } } },
  jures: { orderBy: { createdAt: "asc" }, select: { userId: true, signeLe: true, user: { select: { name: true, role: true } } } },
  _count: { select: { notes: { where: { valeur: { not: null } } } } },
} as const satisfies Prisma.PassageEpreuveSelect;

export type JurePassage = { userId: string; nom: string; role: RoleJure | "ELEVE"; signeLe: Date | null };
export type ResultatPassage = {
  scoreTotal: number;
  scoreMax: number;
  competencesValidees: number;
  competencesTotal: number;
  decision: "VALIDE" | "NON_VALIDE";
};

export type PassageAdmin = {
  id: string;
  inscriptionId: string;
  userId: string;
  nom: string;
  email: string;
  // Inscription passée en abandon après l'ajout à l'épreuve : le planning le signale
  abandon: boolean;
  // Rang d'inscription à la session (ordre « inscription » de la génération en série)
  rang: number;
  debut: Date | null;
  fin: Date | null;
  statut: StatutPassage;
  reporteDepuis: Date | null;
  invitationEnvoyeeLe: Date | null;
  livrableRecuLe: Date | null;
  figeLe: Date | null;
  resultat: ResultatPassage | null;
  candidatSigneLe: Date | null;
  autoEvaluee: boolean;
  // Critères déjà notés par les jurés (avant le gel : « en cours de notation »)
  notesSaisies: number;
  jures: JurePassage[];
};

export type EpreuveSession = {
  id: string;
  // Intitulé affiché : celui de l'épreuve, sinon le titre de la grille
  titre: string;
  intitule: string | null;
  grille: { id: string; titre: string; archivee: boolean; competences: number; criteres: number };
  modalite: ModaliteEpreuve;
  lieu: string | null;
  lienVisio: string | null;
  dureePresentationMin: number;
  dureeQuestionsMin: number;
  dureeCreneauMin: number;
  transitionMin: number;
  // Instantané posé : des notes existent, grille et durées ne changent plus
  figee: boolean;
  passages: PassageAdmin[];
  // Dernière invitation envoyée à chaque juré pour cette épreuve
  invitations: { userId: string; le: Date }[];
};

const roleJure = (role: string): JurePassage["role"] => (role === "ADMIN" || role === "FORMATEUR" || role === "JURY" ? role : "ELEVE");

// Sans horaire en dernier, puis par heure, puis par nom
function trierPassages(a: PassageAdmin, b: PassageAdmin) {
  if (a.debut && b.debut && a.debut.getTime() !== b.debut.getTime()) return a.debut.getTime() - b.debut.getTime();
  if (a.debut && !b.debut) return -1;
  if (!a.debut && b.debut) return 1;
  return a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" });
}

function versPassage(p: Prisma.PassageEpreuveGetPayload<{ select: typeof SELECTION_PASSAGE }>, rang: number): PassageAdmin {
  const resultat =
    p.figeLe && p.decision && p.scoreTotal !== null && p.scoreMax !== null && p.competencesValidees !== null && p.competencesTotal !== null
      ? {
          scoreTotal: p.scoreTotal,
          scoreMax: p.scoreMax,
          competencesValidees: p.competencesValidees,
          competencesTotal: p.competencesTotal,
          decision: p.decision,
        }
      : null;
  return {
    id: p.id,
    inscriptionId: p.inscriptionId,
    userId: p.inscription.user.id,
    nom: p.inscription.user.name,
    email: p.inscription.user.email,
    abandon: p.inscription.statut === "ABANDON",
    rang,
    debut: p.debut,
    fin: p.fin,
    statut: p.statut,
    reporteDepuis: p.reporteDepuis,
    invitationEnvoyeeLe: p.invitationEnvoyeeLe,
    livrableRecuLe: p.livrableRecuLe,
    figeLe: p.figeLe,
    resultat,
    candidatSigneLe: p.candidatSigneLe,
    autoEvaluee: p.autoEvaluationLe !== null,
    notesSaisies: p._count.notes,
    jures: p.jures.map((j) => ({ userId: j.userId, nom: j.user.name, role: roleJure(j.user.role), signeLe: j.signeLe })),
  };
}

// Invitations des jurés journalisées (Activite sur le compte du juré), par épreuve : la plus récente de chaque juré
async function dernieresInvitations(epreuveIds: string[]) {
  if (!epreuveIds.length) return new Map<string, { userId: string; le: Date }[]>();
  const lignes = await prisma.activite.findMany({
    where: { type: ACTIVITE_JURY.invitation, OR: epreuveIds.map((id) => ({ details: { path: ["epreuveId"], equals: id } })) },
    orderBy: { createdAt: "desc" },
    select: { userId: true, createdAt: true, details: true },
  });
  const parEpreuve = new Map<string, { userId: string; le: Date }[]>();
  for (const l of lignes) {
    const details = l.details as { epreuveId?: unknown } | null;
    const epreuveId = typeof details?.epreuveId === "string" ? details.epreuveId : null;
    if (!epreuveId) continue;
    const liste = parEpreuve.get(epreuveId) ?? [];
    if (!liste.some((i) => i.userId === l.userId)) liste.push({ userId: l.userId, le: l.createdAt });
    parEpreuve.set(epreuveId, liste);
  }
  return parEpreuve;
}

// Épreuves d'une session, avec leurs passages (candidat, jurés, statut, invitation, livrable, score, décision)
export async function epreuvesDeSession(sessionId: string): Promise<EpreuveSession[]> {
  const [epreuves, inscriptions] = await Promise.all([
    prisma.epreuveCertification.findMany({
      where: { sessionId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        intitule: true,
        modalite: true,
        lieu: true,
        lienVisio: true,
        dureePresentationMin: true,
        dureeQuestionsMin: true,
        dureeCreneauMin: true,
        transitionMin: true,
        instantaneLe: true,
        grille: {
          select: {
            id: true,
            titre: true,
            archiveeLe: true,
            competences: { select: { _count: { select: { criteres: true } } } },
          },
        },
        passages: { select: SELECTION_PASSAGE },
      },
    }),
    prisma.inscription.findMany({ where: { sessionId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } }),
  ]);
  const rangs = new Map(inscriptions.map((i, rang) => [i.id, rang]));
  const invitations = await dernieresInvitations(epreuves.map((e) => e.id));
  return epreuves.map((e) => ({
    id: e.id,
    titre: e.intitule ?? e.grille.titre,
    intitule: e.intitule,
    grille: {
      id: e.grille.id,
      titre: e.grille.titre,
      archivee: e.grille.archiveeLe !== null,
      competences: e.grille.competences.length,
      criteres: e.grille.competences.reduce((n, c) => n + c._count.criteres, 0),
    },
    modalite: e.modalite,
    lieu: e.lieu,
    lienVisio: e.lienVisio,
    dureePresentationMin: e.dureePresentationMin,
    dureeQuestionsMin: e.dureeQuestionsMin,
    dureeCreneauMin: e.dureeCreneauMin,
    transitionMin: e.transitionMin,
    figee: e.instantaneLe !== null,
    passages: e.passages.map((p) => versPassage(p, rangs.get(p.inscriptionId) ?? Number.MAX_SAFE_INTEGER)).sort(trierPassages),
    invitations: invitations.get(e.id) ?? [],
  }));
}

export type GrilleChoix = { id: string; titre: string; certification: string; competences: number; archivee: boolean };

// Grilles proposées pour une épreuve : les grilles non archivées qui ont au moins une compétence (même règle que
// grillesChoix, lib/qualiopi/jury/grilles.ts). Avec `sessionId`, aussi celles des épreuves de la session, même
// archivées, pour que le formulaire de modification les montre (grillesChoix ne les rend pas).
export async function grillesProposees(sessionId?: string): Promise<GrilleChoix[]> {
  const grilles = await prisma.grilleEvaluation.findMany({
    where: { OR: [{ archiveeLe: null, competences: { some: {} } }, ...(sessionId ? [{ epreuves: { some: { sessionId } } }] : [])] },
    orderBy: [{ titre: "asc" }, { id: "asc" }],
    select: {
      id: true,
      titre: true,
      archiveeLe: true,
      certificationType: true,
      certificationCode: true,
      certificationIntitule: true,
      blocCode: true,
      _count: { select: { competences: true } },
    },
  });
  return grilles.map((g) => ({
    id: g.id,
    titre: g.titre,
    certification: [
      g.certificationCode ? (g.certificationType === "AUTRE" ? g.certificationCode : `${g.certificationType}${g.certificationCode}`) : null,
      g.blocCode,
    ]
      .filter(Boolean)
      .join(" · "),
    competences: g._count.competences,
    archivee: g.archiveeLe !== null,
  }));
}

export type JureChoix = { id: string; nom: string; email: string; role: RoleJure };

// Comptes qu'on peut désigner jurés : jurés extérieurs, formateurs et administrateurs (jamais les comptes d'aperçu)
export async function juresChoix(): Promise<JureChoix[]> {
  const comptes = await prisma.user.findMany({
    where: { role: { in: [...ROLES_JURE] }, ...SANS_APERCU },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, email: true, role: true },
  });
  return comptes.flatMap((c) =>
    c.role === "ADMIN" || c.role === "FORMATEUR" || c.role === "JURY" ? [{ id: c.id, nom: c.name, email: c.email, role: c.role }] : [],
  );
}

// ---------- Épreuves ----------

export type DonneesEpreuve = {
  grilleId: string;
  intitule: string | null;
  modalite: ModaliteEpreuve;
  lieu: string | null;
  lienVisio: string | null;
  dureePresentationMin: number;
  dureeQuestionsMin: number;
};

// Une grille se choisit pour une épreuve si elle existe, n'est pas archivée et a au moins une compétence
const GRILLE_UTILISABLE = { archiveeLe: true, _count: { select: { competences: true } } } as const;
function refusGrille(g: { archiveeLe: Date | null; _count: { competences: number } } | null): string | null {
  if (!g) return "Cette grille n’existe plus. Rechargez la page.";
  if (g.archiveeLe) return "Cette grille est archivée. Choisissez-en une autre, ou désarchivez-la.";
  if (!g._count.competences) return `Cette grille n’a encore aucune compétence${FINE}: complétez-la avant de l’utiliser.`;
  return null;
}

export async function creerEpreuve(sessionId: string, d: DonneesEpreuve): Promise<Resultat<{ id: string }>> {
  const [session, grille] = await Promise.all([
    prisma.sessionFormation.count({ where: { id: sessionId } }),
    prisma.grilleEvaluation.findUnique({ where: { id: d.grilleId }, select: GRILLE_UTILISABLE }),
  ]);
  if (!session) return { ok: false, erreur: "Cette session n’existe plus. Rechargez la page." };
  const refus = refusGrille(grille);
  if (refus) return { ok: false, erreur: refus };
  const { id } = await prisma.epreuveCertification.create({ data: { sessionId, ...d }, select: { id: true } });
  return { ok: true, donnees: { id } };
}

// Grille et durées ne changent que tant que l'instantané est vide (aucune note posée) : la clause `where` le revérifie
// au moment d'écrire, une première note arrivée entre-temps fait refuser.
export async function modifierEpreuve(id: string, sessionId: string, d: DonneesEpreuve): Promise<Resultat> {
  const avant = await prisma.epreuveCertification.findFirst({
    where: { id, sessionId },
    select: { grilleId: true, dureePresentationMin: true, dureeQuestionsMin: true, instantaneLe: true },
  });
  if (!avant) return { ok: false, erreur: EPREUVE_ABSENTE };
  const figeeChange = avant.grilleId !== d.grilleId || avant.dureePresentationMin !== d.dureePresentationMin || avant.dureeQuestionsMin !== d.dureeQuestionsMin;
  if (figeeChange && avant.grilleId !== d.grilleId) {
    const refus = refusGrille(await prisma.grilleEvaluation.findUnique({ where: { id: d.grilleId }, select: GRILLE_UTILISABLE }));
    if (refus) return { ok: false, erreur: refus };
  }
  const { count } = await prisma.epreuveCertification.updateMany({
    where: { id, sessionId, ...(figeeChange ? { instantane: { equals: Prisma.DbNull } } : {}) },
    data: d,
  });
  if (count) return { ok: true, donnees: null };
  return {
    ok: false,
    erreur: `Des notes sont déjà posées sur cette épreuve${FINE}: la grille et les durées ne changent plus. Le reste se modifie toujours.`,
  };
}

// Ce que la suppression d'une épreuve emporte (dit dans la confirmation)
export async function contenuEpreuve(id: string) {
  const [passages, planifies, notes, jures, figes] = await Promise.all([
    prisma.passageEpreuve.count({ where: { epreuveId: id } }),
    prisma.passageEpreuve.count({ where: { epreuveId: id, debut: { not: null } } }),
    prisma.notePassage.count({ where: { passage: { epreuveId: id }, valeur: { not: null } } }),
    prisma.passageJure.count({ where: { passage: { epreuveId: id } } }),
    prisma.passageEpreuve.count({ where: { epreuveId: id, figeLe: { not: null } } }),
  ]);
  return { passages, planifies, notes, jures, figes };
}

// Refusée dès qu'une grille de l'épreuve est signée (une preuve d'examen ne part pas avec un clic) : rouvrir ou garder.
// La condition est dans la clause `where` : une signature arrivée pendant la confirmation fait refuser.
export async function supprimerEpreuve(id: string): Promise<Resultat> {
  const { count } = await prisma.epreuveCertification.deleteMany({ where: { id, passages: { none: { figeLe: { not: null } } } } });
  if (count) return { ok: true, donnees: null };
  const figes = await prisma.passageEpreuve.count({ where: { epreuveId: id, figeLe: { not: null } } });
  if (!figes) return { ok: false, erreur: "Cette épreuve a déjà été supprimée." };
  return {
    ok: false,
    erreur: `${figes > 1 ? `${figes} grilles de cette épreuve sont signées` : "Une grille de cette épreuve est signée"}${FINE}: elle ne se supprime pas.`,
  };
}

// ---------- Passages ----------

// « Ajouter les stagiaires » : un passage par inscrit de la session, sauf les abandons. Idempotent : l'unicité
// (épreuve, inscription) écarte ceux qui y sont déjà, même pendant un double clic.
export async function ajouterPassages(epreuveId: string): Promise<Resultat<{ ajoutes: number; deja: number; abandons: number }>> {
  const epreuve = await prisma.epreuveCertification.findUnique({
    where: { id: epreuveId },
    select: { sessionId: true, passages: { select: { inscriptionId: true } } },
  });
  if (!epreuve) return { ok: false, erreur: EPREUVE_ABSENTE };
  const deja = new Set(epreuve.passages.map((p) => p.inscriptionId));
  const inscriptions = await prisma.inscription.findMany({ where: { sessionId: epreuve.sessionId }, select: { id: true, statut: true } });
  const nouvelles = inscriptions.filter((i) => !deja.has(i.id) && i.statut !== "ABANDON");
  const abandons = inscriptions.filter((i) => !deja.has(i.id) && i.statut === "ABANDON").length;
  const { count } = nouvelles.length
    ? await prisma.passageEpreuve.createMany({ data: nouvelles.map((i) => ({ epreuveId, inscriptionId: i.id })), skipDuplicates: true })
    : { count: 0 };
  // Déjà là : ceux de l'épreuve, plus ceux qu'un double clic a ajoutés entre la lecture et l'écriture
  return { ok: true, donnees: { ajoutes: count, deja: deja.size + (nouvelles.length - count), abandons } };
}

type PassageLu = {
  debut: Date | null;
  statut: StatutPassage;
  reporteDepuis: Date | null;
  invitationEnvoyeeLe: Date | null;
};

// Nouvel horaire d'un passage. Un passage qui avait déjà un horaire et dont le candidat avait été convoqué (ou qui
// était absent ou reporté) est « décalé » : son premier début est gardé (`reporteDepuis`) et la convocation est à
// renvoyer. Une première planification, ou une correction avant toute convocation, ne laisse pas de trace de report.
function nouvelHoraire(p: PassageLu, debut: Date, fin: Date) {
  const change = p.debut?.getTime() !== debut.getTime();
  const decale = change && p.debut !== null && (p.invitationEnvoyeeLe !== null || p.statut === "ABSENT" || p.statut === "REPORTE");
  return {
    debut,
    fin,
    statut: p.statut === "PASSE" ? ("PASSE" as const) : ("PLANIFIE" as const),
    ...(decale ? { reporteDepuis: p.reporteDepuis ?? p.debut } : {}),
    ...(change ? { invitationEnvoyeeLe: null } : {}),
  };
}

export type ModificationPassage =
  | { action: "horaire"; id: string; debut: Date; fin: Date }
  | { action: "reporter"; id: string }
  | { action: "statut"; id: string; statut: StatutPassage }
  | { action: "livrable"; id: string; recu: boolean };

// Un geste de la ligne du planning. Écrit seulement si le passage n'est pas gelé (clause `where`).
export async function modifierPassage(m: ModificationPassage, maintenant: Date = new Date()): Promise<Resultat> {
  const p = await prisma.passageEpreuve.findUnique({
    where: { id: m.id },
    select: { debut: true, statut: true, reporteDepuis: true, invitationEnvoyeeLe: true, livrableRecuLe: true, figeLe: true },
  });
  if (!p) return { ok: false, erreur: PASSAGE_ABSENT };
  if (p.figeLe) return { ok: false, erreur: GRILLE_SIGNEE };

  let data: Prisma.PassageEpreuveUpdateManyMutationInput;
  if (m.action === "horaire") data = nouvelHoraire(p, m.debut, m.fin);
  else if (m.action === "livrable") data = { livrableRecuLe: m.recu ? (p.livrableRecuLe ?? maintenant) : null };
  else {
    const statut = m.action === "reporter" ? "REPORTE" : m.statut;
    if (statut === p.statut && !(statut === "REPORTE" && p.debut)) return { ok: true, donnees: null };
    if ((statut === "PLANIFIE" || statut === "PASSE") && !p.debut)
      return { ok: false, erreur: `Ce passage n’a pas d’horaire${FINE}: donnez-lui d’abord une date et une heure.` };
    if (statut === "REPORTE")
      // Reporté à une date à fixer : l'horaire part, le premier début reste, la convocation sera à renvoyer
      data = { statut, debut: null, fin: null, reporteDepuis: p.reporteDepuis ?? p.debut, invitationEnvoyeeLe: null };
    else if (statut === "A_PLANIFIER") data = { statut, debut: null, fin: null, invitationEnvoyeeLe: null };
    else data = { statut };
  }
  const { count } = await prisma.passageEpreuve.updateMany({ where: { id: m.id, figeLe: null }, data });
  return count ? { ok: true, donnees: null } : { ok: false, erreur: GRILLE_SIGNEE };
}

// Retire un candidat du planning de l'épreuve (pas de la session) ; refusé une fois la grille signée
export async function supprimerPassage(id: string): Promise<Resultat<{ notes: number }>> {
  const p = await prisma.passageEpreuve.findUnique({ where: { id }, select: { figeLe: true, _count: { select: { notes: true } } } });
  if (!p) return { ok: false, erreur: "Ce passage a déjà été retiré." };
  if (p.figeLe) return { ok: false, erreur: GRILLE_SIGNEE };
  const { count } = await prisma.passageEpreuve.deleteMany({ where: { id, figeLe: null } });
  return count ? { ok: true, donnees: { notes: p._count.notes } } : { ok: false, erreur: GRILLE_SIGNEE };
}

export type DonneesSerie = {
  jour: string;
  heureDebut: string;
  dureeMin: number;
  transitionMin: number;
  pauses: PauseSerie[];
  ordre: OrdreSerie;
  portee: "sans_horaire" | "tous";
};

// Génération en série : les créneaux (lib/qualiopi/jury/planning.ts) attribués aux passages visés, dans l'ordre choisi.
// Visés : les passages sans horaire (portée « sans_horaire »), ou tous les passages qui ne sont ni signés, ni passés, ni
// absents (« tous » : les horaires déjà posés sont remplacés, avec les règles de décalage de `nouvelHoraire`). Les
// inscriptions abandonnées sont laissées de côté. La durée et la transition deviennent les réglages par défaut de l'épreuve.
export async function genererPlanning(
  epreuveId: string,
  d: DonneesSerie,
): Promise<Resultat<{ planifies: number; premier: Date | null; dernier: Date | null }>> {
  return prisma.$transaction(async (tx) => {
    const epreuve = await tx.epreuveCertification.findUnique({
      where: { id: epreuveId },
      select: {
        sessionId: true,
        passages: {
          where: { figeLe: null, statut: { notIn: ["PASSE", "ABSENT"] }, inscription: { statut: { not: "ABANDON" } } },
          select: {
            id: true,
            debut: true,
            statut: true,
            reporteDepuis: true,
            invitationEnvoyeeLe: true,
            inscriptionId: true,
            inscription: { select: { user: { select: { name: true } } } },
          },
        },
      },
    });
    if (!epreuve) return { ok: false, erreur: EPREUVE_ABSENTE };
    const vises = epreuve.passages.filter((p) => d.portee === "tous" || p.debut === null);
    if (!vises.length) return { ok: false, erreur: d.portee === "tous" ? "Aucun passage à planifier." : "Tous les passages ont déjà un horaire." };
    const rangs = new Map(
      (await tx.inscription.findMany({ where: { sessionId: epreuve.sessionId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } })).map(
        (i, rang) => [i.id, rang],
      ),
    );
    const creneaux = genererCreneaux({ ...d, nombre: vises.length });
    const paires = attribuerCreneaux(
      vises.map((p) => ({ ...p, nom: p.inscription.user.name, rang: rangs.get(p.inscriptionId) })),
      creneaux,
      d.ordre,
    );
    for (const { passage, creneau } of paires) {
      await tx.passageEpreuve.updateMany({ where: { id: passage.id, figeLe: null }, data: nouvelHoraire(passage, creneau.debut, creneau.fin) });
    }
    await tx.epreuveCertification.update({ where: { id: epreuveId }, data: { dureeCreneauMin: d.dureeMin, transitionMin: d.transitionMin } });
    return { ok: true, donnees: { planifies: paires.length, premier: creneaux[0]?.debut ?? null, dernier: creneaux.at(-1)?.fin ?? null } };
  });
}

// ---------- Jurés ----------

export type DonneesAffectation = {
  epreuveId: string;
  cible: { type: "jour"; jour: string } | { type: "passages"; passageIds: string[] };
  jureIds: string[];
  mode: "ajouter" | "remplacer";
};

// Désigne des jurés pour des passages choisis ou pour toute une journée (jour de Paris). « remplacer » retire les jurés
// non choisis, sauf ceux qui ont signé. Les passages gelés ne bougent pas (comptés à part).
export async function affecterJures(d: DonneesAffectation): Promise<Resultat<{ passages: number; ajoutes: number; retires: number; signes: number }>> {
  const jureIds = [...new Set(d.jureIds)];
  if (jureIds.length) {
    const valides = await prisma.user.count({ where: { id: { in: jureIds }, role: { in: [...ROLES_JURE] }, ...SANS_APERCU } });
    if (valides !== jureIds.length) return { ok: false, erreur: "Un des jurés choisis n’a plus ce rôle. Rechargez la page." };
  }
  const passages = await prisma.passageEpreuve.findMany({
    where: { epreuveId: d.epreuveId, ...(d.cible.type === "passages" ? { id: { in: d.cible.passageIds } } : { debut: { not: null } }) },
    select: { id: true, debut: true, figeLe: true },
  });
  const cible = d.cible;
  const vises = cible.type === "jour" ? passages.filter((p) => p.debut && partiesParis(p.debut).jour === cible.jour) : passages;
  if (!vises.length) return { ok: false, erreur: cible.type === "jour" ? "Aucun passage planifié ce jour-là." : PASSAGE_ABSENT };
  const ouverts = vises.filter((p) => !p.figeLe).map((p) => p.id);
  const signes = vises.length - ouverts.length;
  if (!ouverts.length) return { ok: false, erreur: `Les grilles de ces passages sont signées${FINE}: leurs jurés ne changent plus.` };

  return prisma.$transaction(async (tx) => {
    const retires =
      d.mode === "remplacer"
        ? (await tx.passageJure.deleteMany({ where: { passageId: { in: ouverts }, signeLe: null, userId: { notIn: jureIds } } })).count
        : 0;
    const { count: ajoutes } = jureIds.length
      ? await tx.passageJure.createMany({ data: ouverts.flatMap((passageId) => jureIds.map((userId) => ({ passageId, userId }))), skipDuplicates: true })
      : { count: 0 };
    return { ok: true as const, donnees: { passages: ouverts.length, ajoutes, retires, signes } };
  });
}

export async function retirerJure(passageId: string, userId: string): Promise<Resultat> {
  const lien = await prisma.passageJure.findUnique({
    where: { passageId_userId: { passageId, userId } },
    select: { signeLe: true, passage: { select: { figeLe: true } } },
  });
  if (!lien) return { ok: false, erreur: "Ce juré n’est plus désigné pour ce passage." };
  if (lien.signeLe) return { ok: false, erreur: `Ce juré a signé la grille${FINE}: il reste désigné.` };
  if (lien.passage.figeLe) return { ok: false, erreur: GRILLE_SIGNEE };
  const { count } = await prisma.passageJure.deleteMany({ where: { passageId, userId, signeLe: null, passage: { figeLe: null } } });
  return count ? { ok: true, donnees: null } : { ok: false, erreur: GRILLE_SIGNEE };
}

// ---------- Vue d'un passage (administration) ----------

export type NoteAdmin = { valeur: ValeurNote | null; observation: string | null; parNom: string | null; majLe: Date };

export async function passageAdmin(id: string) {
  const p = await prisma.passageEpreuve.findUnique({
    where: { id },
    select: {
      id: true,
      debut: true,
      fin: true,
      statut: true,
      reporteDepuis: true,
      invitationEnvoyeeLe: true,
      livrableRecuLe: true,
      synthese: true,
      autoEvaluation: true,
      figeLe: true,
      contenuEmpreinte: true,
      scoreTotal: true,
      scoreMax: true,
      competencesValidees: true,
      competencesTotal: true,
      decision: true,
      candidatSigneLe: true,
      candidatEmpreinte: true,
      inscription: { select: { id: true, statut: true, user: { select: { id: true, name: true, email: true } } } },
      epreuve: {
        select: {
          id: true,
          intitule: true,
          modalite: true,
          lieu: true,
          lienVisio: true,
          dureePresentationMin: true,
          dureeQuestionsMin: true,
          instantane: true,
          grille: { select: SELECTION_GRILLE_SOURCE },
          session: { select: { id: true, nom: true } },
        },
      },
      jures: {
        orderBy: { createdAt: "asc" },
        select: { userId: true, nomSigne: true, signeLe: true, empreinte: true, user: { select: { name: true, role: true } } },
      },
      notes: { select: { critereId: true, valeur: true, observation: true, updatedAt: true, par: { select: { name: true } } } },
    },
  });
  if (!p) return null;
  const instantane = lireInstantane(p.epreuve.instantane);
  // Pas encore de note : la grille vivante, convertie comme la copie qui sera posée (lecture seulement)
  const grille: InstantaneGrille = instantane ?? instantaneDepuisGrille(p.epreuve.grille);
  const notes: Record<string, NoteAdmin> = Object.fromEntries(
    p.notes.map((n) => [
      n.critereId,
      { valeur: estValeurNote(n.valeur) ? n.valeur : null, observation: n.observation, parNom: n.par?.name ?? null, majLe: n.updatedAt },
    ]),
  );
  const reouvertures = await prisma.activite.findMany({
    where: { type: ACTIVITE_JURY.rouverte, userId: p.inscription.user.id, details: { path: ["passageId"], equals: id } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, details: true },
  });
  return {
    id: p.id,
    session: p.epreuve.session,
    epreuve: {
      id: p.epreuve.id,
      titre: p.epreuve.intitule ?? p.epreuve.grille.titre,
      modalite: p.epreuve.modalite,
      lieu: p.epreuve.lieu,
      lienVisio: p.epreuve.lienVisio,
      dureePresentationMin: p.epreuve.dureePresentationMin,
      dureeQuestionsMin: p.epreuve.dureeQuestionsMin,
    },
    candidat: { userId: p.inscription.user.id, nom: p.inscription.user.name, email: p.inscription.user.email, abandon: p.inscription.statut === "ABANDON" },
    inscriptionId: p.inscription.id,
    debut: p.debut,
    fin: p.fin,
    statut: p.statut,
    reporteDepuis: p.reporteDepuis,
    invitationEnvoyeeLe: p.invitationEnvoyeeLe,
    livrableRecuLe: p.livrableRecuLe,
    synthese: p.synthese,
    autoEvaluation: lireAutoEvaluation(p.autoEvaluation),
    figeLe: p.figeLe,
    contenuEmpreinte: p.contenuEmpreinte,
    resultat:
      p.figeLe && p.decision && p.scoreTotal !== null && p.scoreMax !== null && p.competencesValidees !== null && p.competencesTotal !== null
        ? {
            scoreTotal: p.scoreTotal,
            scoreMax: p.scoreMax,
            competencesValidees: p.competencesValidees,
            competencesTotal: p.competencesTotal,
            decision: p.decision,
          }
        : null,
    candidatSigneLe: p.candidatSigneLe,
    candidatEmpreinte: p.candidatEmpreinte,
    grille,
    grilleFigee: instantane !== null,
    notes,
    jures: p.jures.map((j) => ({
      userId: j.userId,
      nom: j.nomSigne ?? j.user.name,
      role: roleJure(j.user.role),
      signeLe: j.signeLe,
      empreinte: j.empreinte,
    })),
    reouvertures: reouvertures.map((r) => {
      const details = r.details as { motif?: unknown; par?: unknown } | null;
      return { le: r.createdAt, motif: typeof details?.motif === "string" ? details.motif : "", par: typeof details?.par === "string" ? details.par : null };
    }),
  };
}

export type PassageVueAdmin = NonNullable<Awaited<ReturnType<typeof passageAdmin>>>;
