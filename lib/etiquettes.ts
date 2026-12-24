import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { SourceEtiquette } from "@/generated/prisma/enums";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { enregistrerEvenements } from "@/lib/evenements-automatisations";
import { FINE, guillemets } from "@/lib/typographie";
import {
  archiverEtiquetteSchema,
  creerEtiquetteSchema,
  etiquetteIdSchema,
  membresEtiquettesSchema,
  nomsEtiquettesSchema,
  recolorerEtiquetteSchema,
  renommerEtiquetteSchema,
  type CreerEtiquetteInput,
  type EtiquetteChoix,
  type MembresEtiquettesInput,
} from "@/lib/validations/etiquettes";
import { type BilanAutomatisations, bilanVide } from "@/lib/validations/automatisations";
import { prochaineCouleur, type CouleurTagChoisie } from "@/lib/validations/tags";

// Tags des membres (modèle Etiquette ; dans l'interface, « tag » = étiquette, « groupe d'accès » = modèle Tag) : de
// simples étiquettes de segmentation, pour l'admin seul. Posé ou retiré, un tag n'ouvre ni ne ferme rien par lui-même ;
// seules les automatisations qui le prennent pour déclencheur agissent (lib/automatisations.ts), après l'écriture. -
// Poser et retirer sont idempotents : un tag déjà posé (ou déjà absent) ne change rien et ne déclenche rien. - Les
// comptes d'aperçu des admins (lib/apercu.ts) ne reçoivent aucun tag. - Archiver retire un tag des choix de l'admin (à
// l'écran) ; ceux qui l'ont le gardent, ses automatisations continuent. - Supprimer un tag ne retire aucun accès : il
// disparaît des membres sans déclencher « tag retiré » ; les accès qu'il avait donnés restent ouverts jusqu'à leur fin
// ou un retrait à la main. Ses automatisations partent avec lui (usageEtiquette, pour l'avertissement de l'écran).

export class ErreurEtiquette extends Error {}

const INTROUVABLE = "Ce tag n’existe plus. Rechargez la page.";
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);

function lire<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, entree: unknown): T {
  const v = schema.safeParse(entree);
  if (!v.success) throw new ErreurEtiquette(v.error.issues[0]?.message ?? "Valeur invalide.");
  return v.data;
}

// ---------- Lecture ----------

export type VueEtiquettes = "actives" | "archivees" | "toutes";

// Tags de l'admin, dans l'ordre de création, avec leurs membres (sans les comptes d'aperçu) et le nombre d'automatisations
// qui les prennent pour déclencheur ou pour cible.
export async function listerEtiquettes(vue: VueEtiquettes = "actives") {
  const where: Prisma.EtiquetteWhereInput = vue === "actives" ? { archiveLe: null } : vue === "archivees" ? { archiveLe: { not: null } } : {};
  const [etiquettes, membres, workflows] = await Promise.all([
    prisma.etiquette.findMany({ where, orderBy: { createdAt: "asc" }, select: { id: true, nom: true, couleur: true, archiveLe: true, createdAt: true } }),
    prisma.etiquetteMembre.groupBy({ by: ["etiquetteId"], where: { user: SANS_APERCU }, _count: { _all: true } }),
    // Workflows qui utilisent chaque tag : déclencheur, audience, exclusions, étapes (comptés une fois chacun)
    prisma.automatisation.findMany({
      select: {
        id: true,
        etiquetteSourceId: true,
        audienceEtiquettes: { select: { id: true } },
        exclusionEtiquettes: { select: { id: true } },
        etapes: { select: { etiquettes: { select: { id: true } } } },
      },
    }),
  ]);
  const parEtiquette = new Map(membres.map((m) => [m.etiquetteId, m._count._all]));
  const workflowsDe = new Map<string, Set<string>>();
  for (const w of workflows) {
    const ids = [w.etiquetteSourceId, ...w.audienceEtiquettes.map((e) => e.id), ...w.exclusionEtiquettes.map((e) => e.id), ...w.etapes.flatMap((e) => e.etiquettes.map((x) => x.id))];
    for (const id of ids) if (id) workflowsDe.set(id, (workflowsDe.get(id) ?? new Set()).add(w.id));
  }
  return etiquettes.map((e) => ({
    ...e,
    membres: parEtiquette.get(e.id) ?? 0,
    automatisations: workflowsDe.get(e.id)?.size ?? 0,
  }));
}

export type EtiquetteAdmin = Awaited<ReturnType<typeof listerEtiquettes>>[number];

// Tags proposés dans les sélecteurs de l'admin (fiche élève, liste des élèves, « Donner un accès », automatisations),
// dans l'ordre de création. `archive` : retiré des choix, sauf là où il est déjà posé. `emailAuAjout` : poser ce tag
// finit par envoyer un e-mail au membre (e-mail d'accès d'un groupe donné, ou e-mail écrit par l'équipe), directement ou
// par une chaîne (tags ajoutés, groupes donnés qui déclenchent « groupe d'accès donné » ; 3 niveaux, comme le moteur) ;
// sert aux avertissements (Resend limité à 100 e-mails par jour). `agitAuRetrait` : une automatisation active réagit à
// son retrait (confirmation sur la fiche).
export async function etiquettesChoix(): Promise<EtiquetteChoix[]> {
  const { workflowsPourEmails } = await import("@/lib/automatisations-admin");
  const [etiquettes, automatisations] = await Promise.all([
    prisma.etiquette.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, nom: true, couleur: true, archiveLe: true } }),
    workflowsPourEmails(),
  ]);
  // Ce qu'un workflow déclenché envoie (une de ses étapes, toutes branches confondues) : un e-mail lui-même, ou par ce
  // qu'il déclenche à son tour
  type Auto = (typeof automatisations)[number];
  const envoieParAuto = (a: Auto, niveau: number, vus: Set<string>): boolean =>
    a.etapes.some(
      (e) =>
        e.action === "ENVOYER_EMAIL" ||
        (e.action === "DONNER_GROUPES" &&
          ((e.config as { envoyerEmail?: boolean } | null)?.envoyerEmail !== false || e.groupes.some((g) => envoieGroupe(g.id, niveau + 1, vus)))) ||
        (e.action === "AJOUTER_TAGS" && e.etiquettes.some((c) => envoieTag(c.id, niveau + 1, vus))),
    );
  const envoieTag = (id: string, niveau: number, vus: Set<string>): boolean => {
    if (niveau > 3 || vus.has(`t:${id}`)) return false;
    vus.add(`t:${id}`);
    return automatisations.filter((a) => a.declencheur === "TAG_AJOUTE" && a.etiquetteSourceId === id).some((a) => envoieParAuto(a, niveau, vus));
  };
  const envoieGroupe = (id: string, niveau: number, vus: Set<string>): boolean => {
    if (niveau > 3 || vus.has(`g:${id}`)) return false;
    vus.add(`g:${id}`);
    return automatisations.filter((a) => a.declencheur === "ACCES_DONNE" && a.groupeSourceId === id).some((a) => envoieParAuto(a, niveau, vus));
  };
  return etiquettes.map(({ archiveLe, ...e }) => ({
    ...e,
    archive: archiveLe !== null,
    emailAuAjout: envoieTag(e.id, 1, new Set()),
    agitAuRetrait: automatisations.some((a) => a.declencheur === "TAG_RETIRE" && a.etiquetteSourceId === e.id),
  }));
}

// Tags d'un membre (fiche élève), avec qui les a posés et quand.
export function etiquettesDuMembre(userId: string) {
  return prisma.etiquetteMembre.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { source: true, createdAt: true, etiquette: { select: { id: true, nom: true, couleur: true, archiveLe: true } } },
  });
}

// Workflows qui utilisent un tag, pour l'avertissement avant de le supprimer ou de l'archiver : ceux qu'il déclenche
// (supprimés avec lui), ceux qui deviendraient incomplets (désactivés) et ceux qui le perdent seulement (audience,
// exclusions, étapes, conditions).
export async function usageEtiquette(id: string) {
  const etiquette = await prisma.etiquette.findUnique({ where: { id }, select: { nom: true, _count: { select: { membres: { where: { user: SANS_APERCU } } } } } });
  if (!etiquette) return null;
  const { workflowsLies } = await import("@/lib/automatisations-admin");
  const lies = await workflowsLies({ genre: "etiquette", id });
  return { nom: etiquette.nom, membres: etiquette._count.membres, declenche: lies.supprimees, desactivees: lies.desactivees, modifiees: lies.modifiees };
}

// ---------- Création et réglages ----------

// Deux tags ne portent pas le même nom, à la casse près : on les confondrait (et l'API d'accès les cherche par leur nom).
async function nomPris(nom: string, saufId?: string) {
  const autre = await prisma.etiquette.findFirst({
    where: { nom: { equals: nom, mode: "insensitive" }, ...(saufId ? { NOT: { id: saufId } } : {}) },
    select: { nom: true },
  });
  return autre ? new ErreurEtiquette(`Le tag ${guillemets(autre.nom)} existe déjà.`) : null;
}

async function couleurProposee() {
  const prises = (await prisma.etiquette.findMany({ select: { couleur: true } })).map((e) => e.couleur as CouleurTagChoisie);
  return prochaineCouleur(prises);
}

const CHAMPS = { id: true, nom: true, couleur: true, archiveLe: true } satisfies Prisma.EtiquetteSelect;

// Nouveau tag. Sans couleur choisie : la première teinte libre de la palette, puis la moins portée.
export async function creerEtiquette(entree: CreerEtiquetteInput) {
  const { nom, couleur } = lire(creerEtiquetteSchema, entree);
  const pris = await nomPris(nom);
  if (pris) throw pris;
  try {
    return await prisma.etiquette.create({ data: { nom, couleur: couleur ?? (await couleurProposee()) }, select: CHAMPS });
  } catch (erreur) {
    // Deux créations simultanées du même nom : la seconde bute sur l'unicité.
    if (codePrisma(erreur) === "P2002") throw (await nomPris(nom)) ?? erreur;
    throw erreur;
  }
}

async function ecrire(id: string, data: Prisma.EtiquetteUpdateInput) {
  try {
    return await prisma.etiquette.update({ where: { id }, data, select: CHAMPS });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") throw new ErreurEtiquette(INTROUVABLE);
    throw erreur;
  }
}

export async function renommerEtiquette(entree: { id: string; nom: string }) {
  const { id, nom } = lire(renommerEtiquetteSchema, entree);
  const pris = await nomPris(nom, id);
  if (pris) throw pris;
  try {
    return await ecrire(id, { nom });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2002") throw (await nomPris(nom, id)) ?? erreur;
    throw erreur;
  }
}

export async function recolorerEtiquette(entree: { id: string; couleur: string }) {
  const { id, couleur } = lire(recolorerEtiquetteSchema, entree);
  return ecrire(id, { couleur });
}

// Archiver (vrai) ou désarchiver (faux). Archivé, le tag sort des choix de l'admin ; rien d'autre ne change.
export async function archiverEtiquette(entree: { id: string; archive: boolean }) {
  const { id, archive } = lire(archiverEtiquetteSchema, entree);
  return ecrire(id, { archiveLe: archive ? new Date() : null });
}

// Supprime un tag : retiré de tous les membres SANS déclencher « tag retiré », donc sans retirer aucun accès (les accès
// qu'il avait donnés restent, avec leur référence). Les workflows qu'il déclenche partent avec lui ; ceux qu'il laisse
// incomplets (étape sans cible, condition sans tag, audience vide) sont désactivés (gardés pour être revus), les autres
// le perdent seulement. Rend ce qui a été fait, pour le message de l'écran.
export async function supprimerEtiquette(entree: { id: string }) {
  const { id } = lire(etiquetteIdSchema, entree);
  const { desactiverWorkflows, workflowsLies } = await import("@/lib/automatisations-admin");
  const lies = await workflowsLies({ genre: "etiquette", id });
  return prisma.$transaction(async (tx) => {
    const etiquette = await tx.etiquette.findUnique({ where: { id }, select: { nom: true, _count: { select: { membres: { where: { user: SANS_APERCU } } } } } });
    if (!etiquette) throw new ErreurEtiquette(INTROUVABLE);
    await desactiverWorkflows(
      tx,
      lies.desactivees.map((a) => a.id),
    );
    await tx.etiquette.delete({ where: { id } });
    return {
      nom: etiquette.nom,
      membres: etiquette._count.membres,
      automatisationsSupprimees: lies.supprimees,
      automatisationsDesactivees: lies.desactivees,
    };
  });
}

// ---------- Écritures sur les membres ----------

export type PoseEtiquette = { etiquetteId: string; userId: string };
// Ce qu'une écriture laisse aux automatisations : niveau de la chaîne, ce qui l'a lancée, sans e-mail d'accès
export type SuiteEtiquettes = { profondeur: number; origine: string | null; silencieux: boolean };
export type EcritureEtiquettes = { faits: PoseEtiquette[]; evenements: string[] };

// Écrit les poses et, DANS LA MÊME TRANSACTION, l'événement « tag ajouté » de chaque pose qu'une automatisation active
// attend (lib/evenements-automatisations.ts) : une coupure après l'écriture ne perd aucune automatisation, le tour de
// lib/automatisations.ts la rejoue. Rend les poses vraiment faites (un tag déjà posé n'y figure pas) et les événements à
// traiter. Tags inconnus refusés ; membres inconnus et comptes d'aperçu ignorés. `journal` : une activité
// « etiquette.ajoutee » par pose (geste de l'admin, API d'accès ; `crees` : tags que l'API vient de créer) ; une
// automatisation journalise elle-même ce qu'elle fait.
export async function ecrirePoses(
  etiquetteIds: string[],
  userIds: string[],
  source: SourceEtiquette,
  journal: { par?: string | null; crees?: string[] } | null = null,
  suite: SuiteEtiquettes = { profondeur: 0, origine: null, silencieux: false },
): Promise<EcritureEtiquettes> {
  const [etiquettes, membres] = await Promise.all([
    prisma.etiquette.findMany({ where: { id: { in: etiquetteIds } }, select: { id: true, nom: true } }),
    prisma.user.findMany({ where: { id: { in: userIds }, ...SANS_APERCU }, select: { id: true } }),
  ]);
  if (etiquettes.length !== new Set(etiquetteIds).size) throw new ErreurEtiquette("Un tag choisi n’existe plus. Rechargez la page.");
  if (!membres.length) return { faits: [], evenements: [] };
  const noms = new Map(etiquettes.map((e) => [e.id, e.nom]));
  return prisma.$transaction(async (tx) => {
    const faits = await tx.etiquetteMembre.createManyAndReturn({
      data: etiquettes.flatMap((e) => membres.map((m) => ({ etiquetteId: e.id, userId: m.id, source }))),
      skipDuplicates: true,
      select: { etiquetteId: true, userId: true },
    });
    if (journal && faits.length) {
      await tx.activite.createMany({
        data: faits.map((p) => ({
          userId: p.userId,
          type: "etiquette.ajoutee",
          details: {
            tag: noms.get(p.etiquetteId) ?? "",
            source,
            ...(journal.par ? { par: journal.par } : {}),
            ...(journal.crees?.includes(p.etiquetteId) ? { cree: true } : {}),
          },
        })),
      });
    }
    const evenements = await enregistrerEvenements(
      tx,
      faits.map((p) => ({ type: "TAG_AJOUTE" as const, userId: p.userId, sourceId: p.etiquetteId, ...suite })),
    );
    return { faits, evenements };
  });
}

// Pendant de ecrirePoses : retire et rend les retraits vraiment faits (un tag absent n'y figure pas), en une requête
// (deux retraits simultanés du même tag n'en comptent qu'un), avec l'événement « tag retiré » de chacun dans la même
// transaction. `journal` : activité « etiquette.retiree ».
export async function ecrireRetraits(
  etiquetteIds: string[],
  userIds: string[],
  journal: { par?: string | null } | null = null,
  suite: SuiteEtiquettes = { profondeur: 0, origine: null, silencieux: false },
): Promise<EcritureEtiquettes> {
  if (!etiquetteIds.length || !userIds.length) return { faits: [], evenements: [] };
  return prisma.$transaction(async (tx) => {
    const faits = await tx.$queryRaw<PoseEtiquette[]>`
      DELETE FROM "EtiquetteMembre"
      WHERE "etiquetteId" = ANY(${etiquetteIds}::text[]) AND "userId" = ANY(${userIds}::text[])
      RETURNING "etiquetteId", "userId"`;
    if (journal && faits.length) {
      const noms = new Map(
        (await tx.etiquette.findMany({ where: { id: { in: [...new Set(faits.map((r) => r.etiquetteId))] } }, select: { id: true, nom: true } })).map((e) => [e.id, e.nom]),
      );
      await tx.activite.createMany({
        data: faits.map((r) => ({
          userId: r.userId,
          type: "etiquette.retiree",
          details: { tag: noms.get(r.etiquetteId) ?? "", ...(journal.par ? { par: journal.par } : {}) },
        })),
      });
    }
    const evenements = await enregistrerEvenements(
      tx,
      faits.map((r) => ({ type: "TAG_RETIRE" as const, userId: r.userId, sourceId: r.etiquetteId, ...suite })),
    );
    return { faits, evenements };
  });
}

export type BilanEtiquettes = { faits: number; automatisations: BilanAutomatisations };

// Applique les événements qui viennent d'être écrits, chacun sa chaîne. Ne lève jamais (le moteur non plus) : ce qui
// échoue reste en attente et le tour le rejoue.
async function appliquerEvenements(ids: string[]): Promise<BilanAutomatisations> {
  if (!ids.length) return bilanVide();
  // Chargé à l'appel : lib/automatisations.ts importe ce module.
  const { traiterEvenements } = await import("@/lib/automatisations");
  return traiterEvenements(ids);
}

type OptionsPose = { source?: SourceEtiquette; par?: string | null; silencieux?: boolean };

// Pose un ou plusieurs tags sur un ou plusieurs membres (geste de l'admin : source MAIN ; `par` : son adresse,
// journalisée), puis applique les automatisations « tag ajouté » des poses nouvelles. Idempotent : un tag déjà posé ne
// déclenche rien. `silencieux` : leurs groupes d'accès sont donnés sans e-mail (opération en masse, don manuel). Lève
// seulement si l'écriture échoue (rien n'est alors posé) ; une automatisation en échec est rejouée par le tour.
export async function poserEtiquettes(entree: MembresEtiquettesInput, { source = "MAIN", par = null, silencieux = false }: OptionsPose = {}): Promise<BilanEtiquettes> {
  const { etiquetteIds, userIds } = lire(membresEtiquettesSchema, entree);
  const { faits, evenements } = await ecrirePoses(etiquetteIds, userIds, source, { par }, { profondeur: 0, origine: par, silencieux });
  return { faits: faits.length, automatisations: await appliquerEvenements(evenements) };
}

// Retire un ou plusieurs tags d'un ou plusieurs membres, puis applique les automatisations « tag retiré » des retraits
// faits (elles ne retirent que les accès que ce tag avait donnés).
export async function retirerEtiquettes(entree: MembresEtiquettesInput, { par = null, silencieux = false }: Omit<OptionsPose, "source"> = {}): Promise<BilanEtiquettes> {
  const { etiquetteIds, userIds } = lire(membresEtiquettesSchema, entree);
  const { faits, evenements } = await ecrireRetraits(etiquetteIds, userIds, { par }, { profondeur: 0, origine: par, silencieux });
  return { faits: faits.length, automatisations: await appliquerEvenements(evenements) };
}

// Tag retrouvé par son nom (à la casse près), créé s'il n'existe pas : pour l'API d'accès, qui nomme les tags.
async function etiquetteDuNom(nom: string): Promise<{ id: string; nom: string; cree: boolean }> {
  const existante = await prisma.etiquette.findFirst({ where: { nom: { equals: nom, mode: "insensitive" } }, select: { id: true, nom: true } });
  if (existante) return { ...existante, cree: false };
  try {
    const creee = await prisma.etiquette.create({ data: { nom, couleur: await couleurProposee() }, select: { id: true, nom: true } });
    console.info(`[etiquettes] tag ${guillemets(creee.nom)} créé par l’API d’accès`);
    return { ...creee, cree: true };
  } catch (erreur) {
    // Créé au même instant par un autre appel : on le relit.
    if (codePrisma(erreur) !== "P2002") throw erreur;
    const creee = await prisma.etiquette.findFirst({ where: { nom: { equals: nom, mode: "insensitive" } }, select: { id: true, nom: true } });
    if (!creee) throw erreur;
    return { ...creee, cree: false };
  }
}

// Champ `tags` de l'API d'accès : tags nommés posés sur l'élève (source AUTOMATISATION, l'automatisation de vente),
// créés s'ils n'existent pas (rendus dans `crees` et notés sur la fiche ; un nom mal orthographié crée donc un autre tag),
// un tag archivé se pose aussi (l'archivage ne vaut que pour les choix de l'admin), puis automatisations appliquées,
// sans e-mail d'accès si l'appel n'en voulait pas (`silencieux`). Idempotent : un appel répété ne pose rien de plus.
export async function poserEtiquettesParNoms(userId: string, noms: string[], { origine = "API d’accès", silencieux = false }: { origine?: string; silencieux?: boolean } = {}) {
  const lus = lire(nomsEtiquettesSchema, noms);
  if (!lus.length) return { poses: [] as string[], deja: [] as string[], crees: [] as string[], automatisations: bilanVide() };
  const etiquettes: { id: string; nom: string; cree: boolean }[] = [];
  for (const nom of lus) etiquettes.push(await etiquetteDuNom(nom));
  const { faits, evenements } = await ecrirePoses(
    etiquettes.map((e) => e.id),
    [userId],
    "AUTOMATISATION",
    { par: origine, crees: etiquettes.filter((e) => e.cree).map((e) => e.id) },
    { profondeur: 0, origine, silencieux },
  );
  const posees = new Set(faits.map((p) => p.etiquetteId));
  return {
    poses: etiquettes.filter((e) => posees.has(e.id)).map((e) => e.nom),
    deja: etiquettes.filter((e) => !posees.has(e.id)).map((e) => e.nom),
    crees: etiquettes.filter((e) => e.cree).map((e) => e.nom),
    automatisations: await appliquerEvenements(evenements),
  };
}

// Message court d'une suppression, pour l'écran : « Tag « X » supprimé (12 membres) ; 2 automatisations supprimées. »
export function resumeSuppression(r: Awaited<ReturnType<typeof supprimerEtiquette>>) {
  const parties = [`Tag ${guillemets(r.nom)} supprimé${r.membres ? ` (${r.membres} membre${r.membres > 1 ? "s" : ""})` : ""}`];
  const n = r.automatisationsSupprimees.length;
  if (n) parties.push(`${n} automatisation${n > 1 ? "s" : ""} supprimée${n > 1 ? "s" : ""}`);
  const d = r.automatisationsDesactivees.length;
  if (d) parties.push(`${d} automatisation${d > 1 ? "s" : ""} désactivée${d > 1 ? "s" : ""}, devenue${d > 1 ? "s" : ""} incomplète${d > 1 ? "s" : ""}`);
  return `${parties.join(`${FINE}; `)}. Aucun accès n’a été retiré.`;
}
