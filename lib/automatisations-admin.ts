import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { appelerWebhookAutomatisation } from "@/lib/actions-automatisations";
import {
  CHAMPS_ETAPE,
  CHAMPS_SOURCE,
  CHAMPS_WORKFLOW,
  type EtapeLue,
  libelleAutomatisation,
  nomSource,
  objectifDe,
  sourceDe,
  suiteDe,
  vueDeclencheur,
  vueEtape,
  type WorkflowLu,
} from "@/lib/automatisations";
import { prisma } from "@/lib/db";
import { FINE, guillemets } from "@/lib/typographie";
import { CLE_TAG_LAB } from "@/lib/validations/acces";
import {
  ajouterEtapeSchema,
  activerAutomatisationSchema,
  automatisationIdSchema,
  CIBLE_DE_LA_CONDITION,
  creerAutomatisationSchema,
  type CreerAutomatisationInput,
  executionsSchema,
  type FiltreExecutions,
  CIBLES_DE_L_ACTION,
  aSeuil,
  declencheurSchema,
  delaiEnHeures,
  delaiEnJours,
  type Disposition,
  dispositionSchema,
  enregistrerDispositionSchema,
  type EnregistrerDispositionInput,
  etapeIdSchema,
  GENRES_SOURCE,
  type GenreSource,
  objectifSchema,
  type ObjectifInput,
  type ReglagesCondition,
  MAX_ETAPES,
  modifierEtapeSchema,
  NOM_MAX,
  problemesDeclencheur,
  problemesEtape,
  problemesWorkflow,
  renommerAutomatisationSchema,
  resumeAudience,
  resumeDeclencheur,
  resumeEtape,
  SOURCE_DU_DECLENCHEUR,
  sourceFacultative,
  type AjouterEtapeInput,
  type DeclencheurInput,
  type EtapeVue,
  type ModifierEtapeInput,
} from "@/lib/validations/automatisations";
import { nouveauSecretWebhook } from "@/lib/webhook-automatisation";

// Administration des workflows (/admin/automatisations et la toile /admin/automatisations/<id>). Le moteur est dans
// lib/automatisations.ts. Chaque écriture est validée par Zod (lib/validations/automatisations.ts) puis vérifiée en base
// (ce qui est désigné existe, est du bon genre ; le Lab n'est ni donné ni retiré ; rien d'archivé n'est ajouté), et lève
// ErreurAutomatisation, rendue en message par les actions de la page.

export class ErreurAutomatisation extends Error {
  constructor(
    message: string,
    // Champ du formulaire en cause, pour placer le message sous lui
    public champ: string | null = null,
  ) {
    super(message);
  }
}

const INTROUVABLE = "Cette automatisation n’existe plus. Rechargez la page.";
const ETAPE_INTROUVABLE = "Cette étape n’existe plus. Rechargez la page.";
const LAB_REFUSE = `Le Lab suit son abonnement Stripe${FINE}: une automatisation ne le donne ni ne le retire.`;
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);
// Fenêtre des abandons montrés sur chaque automatisation (et du filtre de la liste des élèves qui y mène)
export const JOURS_ABANDONS = 30;
export const EXECUTIONS_PAR_PAGE = 30;

function lire<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string; path: PropertyKey[] }[] } } }, entree: unknown): T {
  const v = schema.safeParse(entree);
  if (v.success) return v.data;
  const issue = v.error.issues[0];
  const champ = issue?.path[0];
  throw new ErreurAutomatisation(issue?.message ?? "Valeur invalide.", typeof champ === "string" ? champ : null);
}

// ---------- Lectures ----------

// Ce que la toile propose : les tags (déclencheur, audience, cibles, conditions), les offres (achat, condition), les groupes
// d'accès (`lab` : le Lab, jamais donné ni retiré par une automatisation, mais source, audience ou condition possibles) et
// les formations avec leurs modules, dans l'ordre de création, archivés compris (marqués : ils ne se proposent pas, sauf
// déjà choisis).
export async function choixAutomatisations() {
  const [etiquettes, offres, groupes, formations, lives, automatisations] = await Promise.all([
    prisma.etiquette.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, nom: true, couleur: true, archiveLe: true } }),
    prisma.offre.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, nom: true, archiveeLe: true } }),
    prisma.tag.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, cle: true, nom: true, couleur: true, archiveLe: true, formations: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { titre: true } } },
    }),
    prisma.formation.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        titre: true,
        statut: true,
        modules: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            titre: true,
            ouvertureJours: true,
            ouvertureLe: true,
            // Leçons atelier et quiz : source d'un livrable ou d'un quiz échoué, cible d'une condition « livrable »
            lecons: { where: { type: { in: ["ATELIER", "QUIZ"] } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, titre: true, type: true } },
          },
        },
      },
    }),
    // Lives : les 12 derniers mois et ceux à venir (présence, condition « a assisté »)
    prisma.evenement.findMany({
      where: { debut: { gte: new Date(Date.now() - 365 * 86_400_000) } },
      orderBy: { debut: "desc" },
      take: 200,
      select: { id: true, titre: true, debut: true },
    }),
    prisma.automatisation.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, nom: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } }),
  ]);
  return {
    etiquettes: etiquettes.map(({ archiveLe, ...e }) => ({ ...e, archive: archiveLe !== null })),
    offres: offres.map(({ archiveeLe, ...o }) => ({ ...o, archive: archiveeLe !== null })),
    groupes: groupes.map(({ archiveLe, formations, ...g }) => ({ ...g, archive: archiveLe !== null, lab: g.cle === CLE_TAG_LAB, ouvre: formations.map((f) => f.titre) })),
    formations: formations.map((f) => ({
      id: f.id,
      titre: f.titre,
      brouillon: f.statut !== "PUBLIEE",
      modules: f.modules.map((m) => ({ id: m.id, titre: m.titre, differe: m.ouvertureJours !== null || m.ouvertureLe !== null, lecons: m.lecons })),
    })),
    lives: lives.map((l) => ({ id: l.id, titre: l.titre, debut: l.debut })),
    automatisations: automatisations.map((a) => ({ id: a.id, nom: a.nom ?? libelleAutomatisation(a, nomSource(a)) })),
  };
}
export type ChoixAutomatisations = Awaited<ReturnType<typeof choixAutomatisations>>;

// Les étapes d'un workflow dans l'ordre de lecture (suite principale, puis chaque branche « Oui » avant « Non »)
function enOrdre<T extends { id: string; type: string; parentId: string | null; branche: "OUI" | "NON" | null; ordre: number }>(etapes: T[]) {
  const ordre: T[] = [];
  const parcourir = (parentId: string | null, branche: "OUI" | "NON" | null) => {
    for (const e of suiteDe(etapes, parentId, branche)) {
      ordre.push(e);
      parcourir(e.id, "OUI");
      parcourir(e.id, "NON");
    }
  };
  parcourir(null, null);
  return ordre;
}

const reponse = (le: Date | null, code: number | null, dureeMs: number | null, erreur: string | null) => (le ? { le, code, dureeMs, erreur } : null);

function decrireEtape(e: EtapeLue) {
  const vue = vueEtape(e);
  const archivees = [
    ...e.groupes.filter((g) => g.archiveLe).map((g) => g.nom),
    ...e.etiquettes.filter((t) => t.archiveLe).map((t) => t.nom),
    ...(e.offre?.archiveeLe ? [e.offre.nom] : []),
  ];
  return {
    ...vue,
    resume: resumeEtape(vue),
    problemes: problemesEtape(vue),
    // Lab désigné (ancienne donnée) : à signaler dans le panneau
    lab: e.groupes.some((g) => g.cle === CLE_TAG_LAB),
    archivees,
    webhookDerniere: reponse(e.webhookDernierAppelLe, e.webhookDernierCode, e.webhookDerniereDureeMs, e.webhookDerniereErreur),
    webhookEssai: reponse(e.webhookEssaiLe, e.webhookEssaiCode, e.webhookEssaiDureeMs, e.webhookEssaiErreur),
  };
}
export type EtapeEditeur = ReturnType<typeof decrireEtape>;

function decrireWorkflow(w: WorkflowLu) {
  const declencheur = vueDeclencheur(w);
  const etapes = enOrdre(w.etapes).map(decrireEtape);
  const lu = objectifDe(w.etapes);
  const objectif = lu ? decrireEtape(lu) : null;
  return {
    id: w.id,
    nom: w.nom,
    libelle: libelleAutomatisation(w, nomSource(w)),
    active: w.active,
    actifDepuis: w.actifDepuis,
    declencheur: {
      ...declencheur,
      resume: resumeDeclencheur(declencheur),
      audience: resumeAudience(declencheur),
      problemes: problemesDeclencheur(declencheur),
      sourceArchivee: Boolean(w.etiquetteSource?.archiveLe ?? w.offreSource?.archiveeLe ?? w.groupeSource?.archiveLe),
    },
    etapes,
    objectif,
    problemes: problemesWorkflow({ ...declencheur, etapes: etapes as EtapeVue[], objectif }),
  };
}

async function abandonsParWorkflow() {
  const lignes = await prisma.$queryRaw<{ id: string; n: bigint; membres: bigint }[]>`
    SELECT details->>'automatisationId' AS id, count(*) AS n, count(DISTINCT "userId") AS membres
    FROM "Activite"
    WHERE type = 'automatisation.echec' AND (details->>'dernier')::boolean IS TRUE AND details ? 'automatisationId'
      AND "createdAt" > now() - interval '${Prisma.raw(String(JOURS_ABANDONS))} days'
    GROUP BY 1`;
  return new Map(lignes.map((a) => [a.id, { nombre: Number(a.n), membres: Number(a.membres) }]));
}

async function alertesEnAttenteParWorkflow() {
  const alertes = await prisma.alerteAutomatisation.groupBy({ by: ["automatisationId", "attente"], where: { envoyeeLe: null }, _count: { _all: true } });
  // Raison la plus grave d'abord : abandon (refus définitif de Resend), refus temporaire, quota du jour
  const gravite = { abandon: 3, refus: 2, quota: 1 } as const;
  const parWorkflow = new Map<string, { nombre: number; raison: "abandon" | "refus" | "quota" | null }>();
  for (const a of alertes) {
    const p = parWorkflow.get(a.automatisationId) ?? { nombre: 0, raison: null };
    p.nombre += a._count._all;
    const raison = a.attente === "abandon" || a.attente === "refus" || a.attente === "quota" ? a.attente : null;
    if (raison && (!p.raison || gravite[raison] > gravite[p.raison])) p.raison = raison;
    parWorkflow.set(a.automatisationId, p);
  }
  return parWorkflow;
}

// Tags (modèle Etiquette) qu'un workflow utilise : source, audience, exclusions et cibles des étapes, sans doublon.
function etiquettesUtilisees(w: WorkflowLu) {
  return [
    ...new Set([
      ...(w.etiquetteSource ? [w.etiquetteSource.id] : []),
      ...w.audienceEtiquettes.map((e) => e.id),
      ...w.exclusionEtiquettes.map((e) => e.id),
      ...w.etapes.flatMap((e) => e.etiquettes.map((t) => t.id)),
    ]),
  ];
}

// Le tag du filtre ?etiquette= de la liste (nom et teinte pour le rappel) ; null s'il n'existe pas (le filtre est ignoré).
export async function etiquetteDuFiltre(id: string) {
  if (!id || id.length > 40) return null;
  return prisma.etiquette.findUnique({ where: { id }, select: { id: true, nom: true, couleur: true } });
}

// Liste de /admin/automatisations (comme Circle) : nom, étapes (dans l'ordre), déclencheur en clair, dernière exécution,
// nombre d'exécutions, abandons des 30 derniers jours, alertes en attente, actif.
export async function listerAutomatisations() {
  const [lus, comptes, dernieres, abandons, alertes] = await Promise.all([
    prisma.automatisation.findMany({ orderBy: { createdAt: "asc" }, select: { ...CHAMPS_WORKFLOW, createdAt: true, updatedAt: true } }),
    prisma.executionAutomatisation.groupBy({ by: ["automatisationId", "statut"], _count: { _all: true } }),
    // Dernière exécution, workflow par workflow (index automatisationId + createdAt, une ligne lue chacun) : le
    // DISTINCT ON d'avant triait toute la table des exécutions à chaque ouverture de la liste.
    prisma.$queryRaw<{ automatisationId: string; createdAt: Date; statut: string }[]>`
      SELECT a.id AS "automatisationId", e."createdAt", e.statut::text AS statut
      FROM "Automatisation" a
      CROSS JOIN LATERAL (
        SELECT x."createdAt", x.statut FROM "ExecutionAutomatisation" x
        WHERE x."automatisationId" = a.id ORDER BY x."createdAt" DESC LIMIT 1
      ) e`,
    abandonsParWorkflow(),
    alertesEnAttenteParWorkflow(),
  ]);
  return lus.map((w) => {
    const d = decrireWorkflow(w);
    const siens = comptes.filter((c) => c.automatisationId === w.id);
    const compte = (s?: string) => siens.filter((c) => !s || c.statut === s).reduce((n, c) => n + c._count._all, 0);
    const derniere = dernieres.find((x) => x.automatisationId === w.id);
    return {
      id: d.id,
      nom: d.nom,
      libelle: d.libelle,
      active: d.active,
      declencheur: d.declencheur.declencheur,
      resumeDeclencheur: d.declencheur.resume,
      audience: d.declencheur.audience,
      problemes: d.problemes,
      etapes: d.etapes.map((e) => ({ id: e.id, type: e.type, action: e.action, condition: e.condition, resume: e.resume, complete: !e.problemes.length })),
      // Tags utilisés n'importe où (source, audience, exclusions, étapes) : filtre ?tag= de la liste
      etiquettes: etiquettesUtilisees(w),
      executions: { total: compte(), enCours: compte("EN_COURS") + compte("EN_ATTENTE"), echecs: compte("ECHEC") },
      derniereExecution: derniere ? { le: derniere.createdAt, statut: derniere.statut } : null,
      abandons: abandons.get(w.id) ?? null,
      alertesEnAttente: alertes.get(w.id) ?? null,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
    };
  });
}
export type AutomatisationListe = Awaited<ReturnType<typeof listerAutomatisations>>[number];

// Un workflow pour la toile : déclencheur et audience (résumés, ce qui manque), étapes dans l'ordre de lecture (résumé,
// ce qui manque, dernières réponses d'un appel d'URL), ce qui empêche de l'activer, et l'état de ses exécutions.
export async function lireWorkflow(id: string) {
  const [w, comptes, abandons, alertes] = await Promise.all([
    prisma.automatisation.findUnique({ where: { id }, select: { ...CHAMPS_WORKFLOW, disposition: true } }),
    prisma.executionAutomatisation.groupBy({ by: ["statut"], where: { automatisationId: id }, _count: { _all: true } }),
    abandonsParWorkflow(),
    alertesEnAttenteParWorkflow(),
  ]);
  if (!w) return null;
  const compte = (...s: string[]) => comptes.filter((c) => !s.length || s.includes(c.statut)).reduce((n, c) => n + c._count._all, 0);
  return {
    ...decrireWorkflow(w),
    disposition: lireDisposition(w.disposition),
    executions: { total: compte(), enCours: compte("EN_COURS", "EN_ATTENTE"), terminees: compte("TERMINEE"), echecs: compte("ECHEC"), arretees: compte("ARRETEE") },
    abandons: abandons.get(id) ?? null,
    alertesEnAttente: alertes.get(id) ?? null,
  };
}
export type WorkflowEditeur = NonNullable<Awaited<ReturnType<typeof lireWorkflow>>>;

// Onglet « Exécutions » : les plus récentes d'abord (membre, date, statut, étape atteinte, erreur, reprise prévue)
const STATUTS_DU_FILTRE: Record<FiltreExecutions, ("EN_COURS" | "EN_ATTENTE" | "TERMINEE" | "ECHEC" | "ARRETEE")[] | null> = {
  toutes: null,
  "en-cours": ["EN_COURS", "EN_ATTENTE"],
  terminees: ["TERMINEE"],
  echecs: ["ECHEC"],
  arretees: ["ARRETEE"],
};

export async function executionsWorkflow(entree: { id: string; page?: number; statut?: FiltreExecutions }) {
  const { id, page, statut } = lire(executionsSchema, entree);
  const statuts = STATUTS_DU_FILTRE[statut];
  const where = { automatisationId: id, ...(statuts ? { statut: { in: statuts } } : {}) };
  const [total, lignes] = await Promise.all([
    prisma.executionAutomatisation.count({ where }),
    prisma.executionAutomatisation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * EXECUTIONS_PAR_PAGE,
      take: EXECUTIONS_PAR_PAGE,
      select: {
        id: true,
        statut: true,
        etapeResume: true,
        derniereErreur: true,
        reprendreLe: true,
        attenteJusquA: true,
        essais: true,
        createdAt: true,
        termineeLe: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);
  return { total, page, pages: Math.max(1, Math.ceil(total / EXECUTIONS_PAR_PAGE)), statut, lignes };
}
export type ExecutionsWorkflow = Awaited<ReturnType<typeof executionsWorkflow>>;

// Libellé d'une automatisation d'après son identifiant, un nom choisi entre guillemets (filtre « abandons » de la liste
// des élèves) ; null si elle n'existe plus.
export async function libelleAutomatisationParId(id: string) {
  const a = await prisma.automatisation.findUnique({ where: { id }, select: { nom: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } });
  if (!a) return null;
  return a.nom ? guillemets(a.nom) : libelleAutomatisation(a, nomSource(a));
}

// Nom d'une automatisation pour le titre de l'onglet (son nom, sinon son libellé) ; null si elle n'existe pas.
export async function nomAutomatisation(id: string) {
  const a = await prisma.automatisation.findUnique({ where: { id }, select: { nom: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } });
  if (!a) return null;
  return a.nom ?? libelleAutomatisation(a, nomSource(a));
}

// ---------- Écritures : workflow ----------

// « Nouvelle automatisation » : un brouillon inactif, nommé, sans déclencheur ni étape, ouvert aussitôt sur la toile.
export async function creerBrouillon(entree: CreerAutomatisationInput) {
  const { nom } = lire(creerAutomatisationSchema, entree);
  return prisma.automatisation.create({ data: { nom, active: false }, select: { id: true } });
}

// « Dupliquer » : une copie inactive, « <nom> (copie) » (puis « (copie 2) »…), avec le même déclencheur, la même source,
// le même délai, la même audience et les mêmes exclusions, et l'arbre des étapes avec leurs cibles et leurs réglages.
// Un appel d'URL ne reprend ni son secret ni ses réponses : l'étape reste « à compléter » jusqu'à son enregistrement,
// qui crée un nouveau secret (montré une fois). Rien n'est exécuté ; rend l'identifiant de la copie.
// ---------- Disposition de la toile ----------

// Décalages des blocs déplacés à la main sur la toile (React Flow). Une valeur illisible (base modifiée à la main) vaut une
// disposition automatique : la toile ne doit jamais tomber pour un bloc mal placé.
function lireDisposition(valeur: Prisma.JsonValue | null): Disposition {
  const v = dispositionSchema.safeParse(valeur ?? {});
  return v.success ? v.data : {};
}

// Enregistre les blocs déplacés à la main. Les identifiants qui ne sont plus des étapes de cette automatisation (étape
// supprimée entre-temps, autre automatisation) sont écartés. Écrit sans toucher `updatedAt` : déplacer un bloc ne modifie
// pas l'automatisation (la liste ne la dit pas « modifiée »).
export async function enregistrerDisposition(entree: EnregistrerDispositionInput) {
  const { id, decalages } = lire(enregistrerDispositionSchema, entree);
  const w = await prisma.automatisation.findUnique({ where: { id }, select: { etapes: { select: { id: true } } } });
  if (!w) throw new ErreurAutomatisation(INTROUVABLE);
  const connus = new Set(["declencheur", ...w.etapes.map((e) => e.id)]);
  const gardes = Object.fromEntries(Object.entries(decalages).filter(([cle, d]) => connus.has(cle) && (d.dx || d.dy)));
  const valeur = Object.keys(gardes).length ? JSON.stringify(gardes) : null;
  await prisma.$executeRaw`UPDATE "Automatisation" SET "disposition" = ${valeur}::jsonb WHERE id = ${id}`;
  return { decalages: gardes as Disposition };
}

export async function dupliquerAutomatisation(entree: { id: string }) {
  const { id } = lire(automatisationIdSchema, entree);
  const w = await prisma.automatisation.findUnique({ where: { id }, select: { ...CHAMPS_WORKFLOW, disposition: true } });
  if (!w) throw new ErreurAutomatisation(INTROUVABLE);
  const base = (w.nom ?? libelleAutomatisation(w, nomSource(w))).trim();
  const suffixe = (n: number) => (n > 1 ? ` (copie ${n})` : " (copie)");
  const pris = new Set(
    (await prisma.automatisation.findMany({ where: { nom: { startsWith: base.slice(0, NOM_MAX - 12) } }, select: { nom: true } })).map((a) => a.nom),
  );
  let n = 1;
  const nomDe = (k: number) => `${base.slice(0, NOM_MAX - suffixe(k).length).trimEnd()}${suffixe(k)}`;
  while (pris.has(nomDe(n)) && n < 100) n += 1;
  const relies = (refs: { id: string }[]) => refs.map((r) => ({ id: r.id }));
  return prisma.$transaction(async (tx) => {
    const copie = await tx.automatisation.create({
      data: {
        nom: nomDe(n),
        active: false,
        declencheur: w.declencheur,
        etiquetteSourceId: w.etiquetteSource?.id ?? null,
        offreSourceId: w.offreSource?.id ?? null,
        groupeSourceId: w.groupeSource?.id ?? null,
        formationSourceId: w.formationSource?.id ?? null,
        moduleSourceId: w.moduleSource?.id ?? null,
        leconSourceId: w.leconSource?.id ?? null,
        liveSourceId: w.liveSource?.id ?? null,
        delaiJours: w.delaiJours,
        delaiHeures: w.delaiHeures,
        seuil: w.seuil,
        audienceRestreinte: w.audienceRestreinte,
        audienceEtiquettes: { connect: relies(w.audienceEtiquettes) },
        audienceGroupes: { connect: relies(w.audienceGroupes) },
        exclusionEtiquettes: { connect: relies(w.exclusionEtiquettes) },
      },
      select: { id: true },
    });
    // Parents avant enfants (ordre de lecture) : chaque étape retrouve la copie de sa condition.
    const nouveaux = new Map<string, string>();
    const objectif = objectifDe(w.etapes);
    for (const e of [...enOrdre(w.etapes), ...(objectif ? [objectif] : [])]) {
      const parentId = e.parentId ? nouveaux.get(e.parentId) : null;
      if (e.parentId && !parentId) continue;
      const creee = await tx.etapeAutomatisation.create({
        data: {
          automatisationId: copie.id,
          type: e.type,
          parentId: parentId ?? null,
          branche: e.branche,
          ordre: e.ordre,
          action: e.action,
          condition: e.condition,
          config: (e.config ?? {}) as Prisma.InputJsonValue,
          groupes: { connect: relies(e.groupes) },
          etiquettes: { connect: relies(e.etiquettes) },
          formationId: e.formation?.id ?? null,
          offreId: e.offre?.id ?? null,
          leconId: e.lecon?.id ?? null,
          moduleId: e.module?.id ?? null,
          liveId: e.live?.id ?? null,
          // « Sortir des automatisations » : jamais de la copie elle-même (elle ne figure pas dans la liste de l'original)
          automatisationsCibles: { connect: relies(e.automatisationsCibles) },
        },
        select: { id: true },
      });
      nouveaux.set(e.id, creee.id);
    }
    // Les blocs déplacés à la main gardent leur place dans la copie (identifiants des étapes copiées)
    const decalages = Object.entries(lireDisposition(w.disposition)).flatMap(([cle, d]) => {
      const nouvelle = cle === "declencheur" ? cle : nouveaux.get(cle);
      return nouvelle ? [[nouvelle, d] as const] : [];
    });
    if (decalages.length) await tx.automatisation.update({ where: { id: copie.id }, data: { disposition: Object.fromEntries(decalages) } });
    return { id: copie.id };
  });
}

export async function renommerAutomatisation(entree: { id: string; nom: string | null }) {
  const { id, nom } = lire(renommerAutomatisationSchema, entree);
  const { count } = await prisma.automatisation.updateMany({ where: { id }, data: { nom } });
  if (!count) throw new ErreurAutomatisation(INTROUVABLE);
  return { id, nom };
}

// Bloc « Déclencheur » : déclencheur, source, délai, seuil et audience. La source existe et est d'un genre que le
// déclencheur accepte (une leçon atelier pour un livrable, une leçon quiz pour un quiz) ; une source archivée n'est
// acceptée que si elle l'était déjà ; une source facultative peut rester vide (toutes). Changer de déclencheur, de
// source, de délai ou de seuil remet `actifDepuis` à maintenant : rien du passé ne se rejoue.
export async function modifierDeclencheur(entree: DeclencheurInput) {
  const v = lire(declencheurSchema, entree);
  const avant = await prisma.automatisation.findUnique({ where: { id: v.id }, select: { declencheur: true, delaiJours: true, delaiHeures: true, seuil: true, ...CHAMPS_SOURCE } });
  if (!avant) throw new ErreurAutomatisation(INTROUVABLE);
  const genres = GENRES_SOURCE[v.declencheur];
  const sourceId = v.sourceId;
  const genre: GenreSource | null = sourceId ? (genres.length > 1 ? v.sourceGenre : (genres[0] ?? null)) : null;
  if (sourceId && (!genre || !genres.includes(genre))) throw new ErreurAutomatisation("Choisissez à nouveau la source du déclencheur.", "sourceId");
  if (!sourceId && genres.length && !sourceFacultative(v.declencheur)) throw new ErreurAutomatisation("Choisissez la source du déclencheur.", "sourceId");
  const nouvelleSource = avant.declencheur !== v.declencheur || (sourceDe(avant)?.id ?? null) !== sourceId;
  const introuvable = new ErreurAutomatisation("La source choisie n’existe plus. Rechargez la page.", "sourceId");
  const archivee = (quoi: string, nom: string) => new ErreurAutomatisation(`${quoi} ${guillemets(nom)} est archivé${FINE}: désarchivez-le d’abord.`, "sourceId");
  if (sourceId && genre === "etiquette") {
    const e = await prisma.etiquette.findUnique({ where: { id: sourceId }, select: { nom: true, archiveLe: true } });
    if (!e) throw introuvable;
    if (e.archiveLe && nouvelleSource) throw archivee("Le tag", e.nom);
  } else if (sourceId && genre === "offre") {
    const o = await prisma.offre.findUnique({ where: { id: sourceId }, select: { nom: true, archiveeLe: true } });
    if (!o) throw introuvable;
    if (o.archiveeLe && nouvelleSource) throw new ErreurAutomatisation(`L’offre ${guillemets(o.nom)} est archivée${FINE}: désarchivez-la d’abord.`, "sourceId");
  } else if (sourceId && genre === "groupe") {
    const g = await prisma.tag.findUnique({ where: { id: sourceId }, select: { nom: true, archiveLe: true } });
    if (!g) throw introuvable;
    if (g.archiveLe && nouvelleSource) throw archivee("Le groupe d’accès", g.nom);
  } else if (sourceId && genre === "formation") {
    if (!(await prisma.formation.count({ where: { id: sourceId } }))) throw introuvable;
  } else if (sourceId && genre === "module") {
    if (!(await prisma.module.count({ where: { id: sourceId } }))) throw introuvable;
  } else if (sourceId && genre === "lecon") {
    const l = await prisma.lecon.findUnique({ where: { id: sourceId }, select: { type: true } });
    if (!l) throw introuvable;
    const attendu = v.declencheur === "QUIZ_ECHOUE" ? "QUIZ" : "ATELIER";
    if (l.type !== attendu) throw new ErreurAutomatisation(attendu === "QUIZ" ? "Choisissez une leçon quiz." : "Choisissez une leçon atelier.", "sourceId");
  } else if (sourceId && genre === "live") {
    if (!(await prisma.evenement.count({ where: { id: sourceId } }))) throw introuvable;
  }
  // Audience : ce qui est choisi existe (les tags et groupes visés ne comptent que si l'audience est restreinte ; les
  // exclusions, toujours), chaque erreur sous son propre champ
  const visesTags = v.audienceRestreinte ? v.audienceEtiquettes : [];
  const visesGroupes = v.audienceRestreinte ? v.audienceGroupes : [];
  if ((await prisma.etiquette.count({ where: { id: { in: visesTags } } })) !== visesTags.length) {
    throw new ErreurAutomatisation("Un tag choisi n’existe plus. Rechargez la page.", "audienceEtiquettes");
  }
  if ((await prisma.tag.count({ where: { id: { in: visesGroupes } } })) !== visesGroupes.length) {
    throw new ErreurAutomatisation("Un groupe d’accès choisi n’existe plus. Rechargez la page.", "audienceGroupes");
  }
  if ((await prisma.etiquette.count({ where: { id: { in: v.exclusionEtiquettes } } })) !== v.exclusionEtiquettes.length) {
    throw new ErreurAutomatisation("Un tag exclu n’existe plus. Rechargez la page.", "exclusionEtiquettes");
  }
  const delaiJours = delaiEnJours(v.declencheur) ? v.delaiJours : null;
  const delaiHeures = delaiEnHeures(v.declencheur) ? v.delaiHeures : null;
  const seuil = aSeuil(v.declencheur) ? v.seuil : null;
  const declencheurChange = nouvelleSource || avant.delaiJours !== delaiJours || avant.delaiHeures !== delaiHeures || avant.seuil !== seuil;
  const relies = (ids: string[]) => ids.map((id) => ({ id }));
  const colonne = (g: GenreSource) => (genre === g ? sourceId : null);
  try {
    await prisma.automatisation.update({
      where: { id: v.id },
      data: {
        declencheur: v.declencheur,
        etiquetteSourceId: colonne("etiquette"),
        offreSourceId: colonne("offre"),
        groupeSourceId: colonne("groupe"),
        formationSourceId: colonne("formation"),
        moduleSourceId: colonne("module"),
        leconSourceId: colonne("lecon"),
        liveSourceId: colonne("live"),
        delaiJours,
        delaiHeures,
        seuil,
        audienceRestreinte: v.audienceRestreinte,
        // Audience « tous » : les tags et groupes visés sont oubliés ; les exclusions restent
        audienceEtiquettes: { set: relies(visesTags) },
        audienceGroupes: { set: relies(visesGroupes) },
        exclusionEtiquettes: { set: relies(v.exclusionEtiquettes) },
        ...(declencheurChange ? { actifDepuis: new Date() } : {}),
      },
    });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025" || codePrisma(erreur) === "P2003") throw new ErreurAutomatisation("Cette automatisation, sa source ou un élément choisi n’existe plus. Rechargez la page.");
    throw erreur;
  }
  return { id: v.id };
}

// Activer (vrai) ou désactiver (faux). Refusé tant que le déclencheur, l'audience ou une étape sont incomplets, ou sans
// action : la raison est rendue. Activé, il repart de maintenant (`actifDepuis` : rien du passé ne se rejoue).
export async function activerAutomatisation(entree: { id: string; active: boolean }) {
  const { id, active } = lire(activerAutomatisationSchema, entree);
  const w = await prisma.automatisation.findUnique({ where: { id }, select: CHAMPS_WORKFLOW });
  if (!w) throw new ErreurAutomatisation(INTROUVABLE);
  if (active) {
    const { problemes } = decrireWorkflow(w);
    if (problemes.length) throw new ErreurAutomatisation(`Pas encore activable${FINE}: ${problemes.map((p) => p.charAt(0).toLowerCase() + p.slice(1)).join(" ")}`);
    if (w.active) return { id, active };
  }
  await prisma.automatisation.update({ where: { id }, data: { active, ...(active ? { actifDepuis: new Date() } : {}) } });
  return { id, active };
}

// Supprime un workflow, ses étapes et ses exécutions (en cours comprises : elles s'arrêtent). Les accès et tags déjà
// donnés restent ; un accès donné par un tag garde sa référence, et un workflow « tag retiré » de ce tag peut toujours le
// retirer.
export async function supprimerAutomatisation(entree: { id: string }) {
  const { id } = lire(automatisationIdSchema, entree);
  const { count } = await prisma.automatisation.deleteMany({ where: { id } });
  if (!count) throw new ErreurAutomatisation(INTROUVABLE);
  return { id };
}

// ---------- Écritures : étapes ----------

// Renumérote une suite (0, 1, 2…) dans l'ordre donné
async function renumeroter(tx: Prisma.TransactionClient, ids: string[]) {
  for (const [ordre, id] of ids.entries()) await tx.etapeAutomatisation.update({ where: { id }, data: { ordre } });
}

const verrouWorkflow = (tx: Prisma.TransactionClient, id: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`workflow:${id}`}))`;

// Nouvelle étape, à sa place dans la suite (parent, branche). Une condition termine toujours sa suite : rien ne
// s'insère après elle (on ajoute dans ses branches). Une condition insérée avant d'autres étapes les emporte dans sa
// branche « Oui ». Réglages par défaut : attendre 1 jour, condition « a » (pas « n'a pas »), action à choisir.
export async function ajouterEtape(entree: AjouterEtapeInput) {
  const v = lire(ajouterEtapeSchema, entree);
  return prisma.$transaction(async (tx) => {
    await verrouWorkflow(tx, v.automatisationId);
    const etapes = await tx.etapeAutomatisation.findMany({ where: { automatisationId: v.automatisationId }, select: { id: true, type: true, parentId: true, branche: true, ordre: true } });
    if (!(await tx.automatisation.count({ where: { id: v.automatisationId } }))) throw new ErreurAutomatisation(INTROUVABLE);
    if (etapes.length >= MAX_ETAPES) throw new ErreurAutomatisation(`${MAX_ETAPES} étapes au plus par automatisation.`);
    if (v.parentId) {
      const parent = etapes.find((e) => e.id === v.parentId);
      if (!parent) throw new ErreurAutomatisation(ETAPE_INTROUVABLE);
      if (parent.type !== "CONDITION" || !v.branche) throw new ErreurAutomatisation("Une étape s’ajoute dans la branche « Oui » ou « Non » d’une condition.");
    } else if (v.branche) throw new ErreurAutomatisation("Seule une condition a des branches.");
    const suite = suiteDe(etapes, v.parentId, v.parentId ? v.branche : null);
    const position = Math.min(v.position, suite.length);
    const condition = suite.findIndex((e) => e.type === "CONDITION");
    if (condition !== -1 && position > condition) {
      throw new ErreurAutomatisation(`Une condition termine sa suite${FINE}: ajoutez l’étape dans sa branche « Oui » ou « Non ».`);
    }
    const config = v.type === "ATTENTE" ? { quantite: 1, unite: "JOURS" } : v.type === "CONDITION" ? { negation: false } : {};
    const cree = await tx.etapeAutomatisation.create({
      data: { automatisationId: v.automatisationId, type: v.type, parentId: v.parentId, branche: v.parentId ? v.branche : null, ordre: position, config },
      select: { id: true },
    });
    const avant = suite.slice(0, position).map((e) => e.id);
    const apres = suite.slice(position).map((e) => e.id);
    if (v.type === "CONDITION" && apres.length) {
      // Les étapes qui suivaient passent dans la branche « Oui » de la nouvelle condition, dans le même ordre
      for (const [ordre, id] of apres.entries()) await tx.etapeAutomatisation.update({ where: { id }, data: { parentId: cree.id, branche: "OUI", ordre } });
      await renumeroter(tx, [...avant, cree.id]);
    } else {
      await renumeroter(tx, [...avant, cree.id, ...apres]);
    }
    return { id: cree.id };
  });
}

// Réglages d'une condition (étape « si / sinon » ou objectif) : la cible existe et est du bon genre (une leçon atelier
// pour un livrable, un live, un groupe facultatif pour l'abonnement) ; seuls les réglages de cette condition sont gardés.
async function donneesCondition(v: ReglagesCondition): Promise<Prisma.EtapeAutomatisationUpdateInput> {
  const genre = CIBLE_DE_LA_CONDITION[v.condition];
  const cibleId = genre === "aucune" ? null : v.cibleId;
  const livrableLecon = genre === "livrable" && v.cibleGenre === "lecon";
  if (cibleId) {
    let existe = 0;
    if (genre === "etiquette") existe = await prisma.etiquette.count({ where: { id: cibleId } });
    else if (genre === "groupe") existe = await prisma.tag.count({ where: { id: cibleId } });
    else if (genre === "formation" || (genre === "livrable" && !livrableLecon)) existe = await prisma.formation.count({ where: { id: cibleId } });
    else if (genre === "offre") existe = await prisma.offre.count({ where: { id: cibleId } });
    else if (genre === "live") existe = await prisma.evenement.count({ where: { id: cibleId } });
    else if (livrableLecon) {
      const l = await prisma.lecon.findUnique({ where: { id: cibleId }, select: { type: true } });
      if (l && l.type !== "ATELIER") throw new ErreurAutomatisation("Choisissez une leçon atelier.", "cibleId");
      existe = l ? 1 : 0;
    }
    if (!existe) throw new ErreurAutomatisation("Ce qui est choisi n’existe plus. Rechargez la page.", "cibleId");
  }
  const config = {
    negation: v.negation,
    ...(v.condition === "PROGRESSION_MIN" ? { seuil: v.seuil } : {}),
    ...(v.condition === "LIVRABLE" ? { livrable: v.livrable } : {}),
    ...(v.condition === "CONNEXION" ? { connexion: v.connexion, ...(v.connexion === "RECENTE" ? { jours: v.jours } : {}) } : {}),
  };
  const formationId = cibleId && (genre === "formation" || (genre === "livrable" && !livrableLecon)) ? cibleId : null;
  return {
    action: null,
    condition: v.condition,
    config,
    etiquettes: { set: genre === "etiquette" && cibleId ? [{ id: cibleId }] : [] },
    groupes: { set: genre === "groupe" && cibleId ? [{ id: cibleId }] : [] },
    formation: formationId ? { connect: { id: formationId } } : { disconnect: true },
    offre: genre === "offre" && cibleId ? { connect: { id: cibleId } } : { disconnect: true },
    lecon: livrableLecon && cibleId ? { connect: { id: cibleId } } : { disconnect: true },
    live: genre === "live" && cibleId ? { connect: { id: cibleId } } : { disconnect: true },
    module: { disconnect: true },
    automatisationsCibles: { set: [] },
  };
}

// Réglages d'une étape, selon son type. Une action garde seulement les champs de son action (le reste est vidé) ; ses
// cibles existent, le Lab n'est ni donné, ni retiré, ni prolongé, et une cible archivée n'est acceptée pour donner, ajouter
// ou prolonger que si elle y était déjà. « Sortir des automatisations » ne désigne jamais l'automatisation elle-même.
// Passer à « appeler une URL » crée le secret de signature, rendu une seule fois (`secret`).
export async function modifierEtape(entree: ModifierEtapeInput) {
  const v = lire(modifierEtapeSchema, entree);
  const avant = await prisma.etapeAutomatisation.findUnique({ where: { id: v.id }, select: { ...CHAMPS_ETAPE, automatisationId: true } });
  if (!avant) throw new ErreurAutomatisation(ETAPE_INTROUVABLE);
  if (avant.type !== v.type) throw new ErreurAutomatisation("Le type d’une étape ne change pas : supprimez-la et ajoutez-en une autre.");
  let data: Prisma.EtapeAutomatisationUpdateInput;
  let secret: string | null = null;

  if (v.type === "ACTION") {
    const genre = CIBLES_DE_L_ACTION[v.action];
    const deja = new Set([...avant.groupes, ...avant.etiquettes].map((c) => c.id));
    const ajoute = v.action === "DONNER_GROUPES" || v.action === "AJOUTER_TAGS" || v.action === "PROLONGER_ACCES";
    // Le Lab : rien ne le donne, le retire ni le prolonge (son abonnement Stripe décide) ; un rappel de ses lives, si
    const labRefuse = v.action === "DONNER_GROUPES" || v.action === "RETIRER_GROUPES" || v.action === "PROLONGER_ACCES";
    let cibles = v.cibles;
    if (genre === "module") cibles = cibles.slice(0, 1);
    if (genre === "automatisation") cibles = cibles.filter((id) => id !== avant.automatisationId);
    if ((genre === "groupe" || genre === "etiquette") && cibles.length) {
      const lues =
        genre === "groupe"
          ? await prisma.tag.findMany({ where: { id: { in: cibles } }, select: { id: true, nom: true, cle: true, archiveLe: true } })
          : await prisma.etiquette.findMany({ where: { id: { in: cibles } }, select: { id: true, nom: true, archiveLe: true } });
      if (lues.length !== cibles.length) throw new ErreurAutomatisation("Une cible choisie n’existe plus. Rechargez la page.", "cibles");
      if (labRefuse && lues.some((c) => "cle" in c && c.cle === CLE_TAG_LAB)) throw new ErreurAutomatisation(LAB_REFUSE, "cibles");
      const archivee = ajoute ? lues.find((c) => c.archiveLe && !deja.has(c.id)) : undefined;
      if (archivee) {
        const quoi = genre === "groupe" ? `Le groupe d’accès ${guillemets(archivee.nom)} est archivé` : `Le tag ${guillemets(archivee.nom)} est archivé`;
        throw new ErreurAutomatisation(`${quoi}${FINE}: désarchivez-le d’abord.`, "cibles");
      }
    } else if (genre === "automatisation" && cibles.length) {
      if ((await prisma.automatisation.count({ where: { id: { in: cibles } } })) !== cibles.length) throw new ErreurAutomatisation("Une automatisation choisie n’existe plus. Rechargez la page.", "cibles");
    } else if (genre === "module" && cibles.length) {
      if (!(await prisma.module.count({ where: { id: cibles[0] } }))) throw new ErreurAutomatisation("Ce module n’existe plus. Rechargez la page.", "cibles");
    }
    const relies = (ids: string[]) => ids.map((id) => ({ id }));
    const config =
      v.action === "DONNER_GROUPES"
        ? { dureeJours: v.dureeJours, envoyerEmail: v.envoyerEmail }
        : v.action === "ENVOYER_EMAIL"
          ? { emailObjet: v.emailObjet, emailMessage: v.emailMessage }
          : v.action === "ALERTER"
            ? { alerteMessage: v.alerteMessage }
            : v.action === "APPELER_URL"
              ? { webhookUrl: v.webhookUrl }
              : v.action === "SORTIR_AUTOMATISATIONS"
                ? { sortie: v.sortie }
                : v.action === "PROLONGER_ACCES"
                  ? { jours: v.jours }
                  : v.action === "NOTE_FICHE"
                    ? { note: v.note }
                    : {};
    if (v.action === "APPELER_URL" && !avant.webhookSecret) secret = nouveauSecretWebhook();
    data = {
      action: v.action,
      condition: null,
      config,
      groupes: { set: genre === "groupe" ? relies(cibles) : [] },
      etiquettes: { set: genre === "etiquette" ? relies(cibles) : [] },
      automatisationsCibles: { set: genre === "automatisation" && v.sortie !== "TOUTES" ? relies(cibles) : [] },
      module: genre === "module" && cibles[0] ? { connect: { id: cibles[0] } } : { disconnect: true },
      formation: { disconnect: true },
      offre: { disconnect: true },
      lecon: { disconnect: true },
      live: { disconnect: true },
      ...(secret ? { webhookSecret: secret } : {}),
      // Une autre action qu'un appel d'URL : son secret et ses réponses sont oubliés
      ...(v.action !== "APPELER_URL"
        ? {
            webhookSecret: null,
            webhookDernierCode: null,
            webhookDerniereDureeMs: null,
            webhookDernierAppelLe: null,
            webhookDerniereErreur: null,
            webhookEssaiCode: null,
            webhookEssaiDureeMs: null,
            webhookEssaiLe: null,
            webhookEssaiErreur: null,
          }
        : {}),
    };
  } else if (v.type === "ATTENTE") {
    data = { config: { quantite: v.quantite, unite: v.unite } };
  } else {
    data = await donneesCondition(v);
  }
  try {
    await prisma.etapeAutomatisation.update({ where: { id: v.id }, data });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025" || codePrisma(erreur) === "P2003") throw new ErreurAutomatisation("Cette étape ou ce qu’elle désigne n’existe plus. Rechargez la page.");
    throw erreur;
  }
  return { id: v.id, secret };
}

// Objectif de l'automatisation (panneau du déclencheur) : une condition, rangée comme une étape OBJECTIF hors de l'arbre
// (une au plus). Atteint, le membre termine son parcours (le moteur la vérifie avant chaque étape et à la reprise après
// une attente). `actif` faux la retire. Les exécutions en route la suivent dès leur prochaine étape.
export async function enregistrerObjectif(entree: ObjectifInput) {
  const v = lire(objectifSchema, entree);
  return prisma.$transaction(async (tx) => {
    await verrouWorkflow(tx, v.automatisationId);
    if (!(await tx.automatisation.count({ where: { id: v.automatisationId } }))) throw new ErreurAutomatisation(INTROUVABLE);
    const existant = await tx.etapeAutomatisation.findFirst({ where: { automatisationId: v.automatisationId, type: "OBJECTIF" }, select: { id: true } });
    if (!v.actif) {
      if (existant) await tx.etapeAutomatisation.delete({ where: { id: existant.id } });
      return { id: null };
    }
    const data = await donneesCondition(v);
    if (existant) {
      await tx.etapeAutomatisation.update({ where: { id: existant.id }, data });
      return { id: existant.id };
    }
    const cree = await tx.etapeAutomatisation.create({ data: { automatisationId: v.automatisationId, type: "OBJECTIF", ordre: 0, config: {} }, select: { id: true } });
    await tx.etapeAutomatisation.update({ where: { id: cree.id }, data });
    return { id: cree.id };
  });
}

// Supprime une étape ; une condition emporte ses deux branches (clé étrangère en cascade). Une exécution qui attendait une
// étape supprimée s'arrête à sa reprise (« étape supprimée »). Un workflow actif qui n'a plus aucune action est désactivé
// dans la même transaction (il consommerait ses déclenchements sans rien faire) : `desactive` le dit à l'écran. Rend le
// nombre d'étapes supprimées.
export async function supprimerEtape(entree: { id: string }) {
  const { id } = lire(etapeIdSchema, entree);
  return prisma.$transaction(async (tx) => {
    const etape = await tx.etapeAutomatisation.findUnique({ where: { id }, select: { automatisationId: true, parentId: true, branche: true } });
    if (!etape) throw new ErreurAutomatisation(ETAPE_INTROUVABLE);
    await verrouWorkflow(tx, etape.automatisationId);
    const toutes = await tx.etapeAutomatisation.findMany({ where: { automatisationId: etape.automatisationId }, select: { id: true, type: true, parentId: true, branche: true, ordre: true } });
    const descendants = new Set([id]);
    for (let ajoute = true; ajoute; ) {
      ajoute = false;
      for (const e of toutes) {
        if (e.parentId && descendants.has(e.parentId) && !descendants.has(e.id)) {
          descendants.add(e.id);
          ajoute = true;
        }
      }
    }
    await tx.etapeAutomatisation.delete({ where: { id } });
    await renumeroter(
      tx,
      suiteDe(toutes, etape.parentId, etape.branche)
        .filter((e) => e.id !== id)
        .map((e) => e.id),
    );
    const resteUneAction = toutes.some((e) => e.type === "ACTION" && !descendants.has(e.id));
    const { count: desactive } = resteUneAction
      ? { count: 0 }
      : await tx.automatisation.updateMany({ where: { id: etape.automatisationId, active: true }, data: { active: false } });
    return { id, supprimees: descendants.size, desactive: desactive > 0 };
  });
}

// Nouveau secret de signature d'une étape « appeler une URL » (l'ancien cesse de valoir tout de suite) : rendu une seule
// fois, à recopier dans n8n ou Make.
export async function regenererSecretWebhook(entree: { id: string }) {
  const { id } = lire(etapeIdSchema, entree);
  const secret = nouveauSecretWebhook();
  const { count } = await prisma.etapeAutomatisation.updateMany({ where: { id, action: "APPELER_URL" }, data: { webhookSecret: secret } });
  if (!count) throw new ErreurAutomatisation(ETAPE_INTROUVABLE);
  return { id, secret };
}

// « Envoyer un essai » : appelle l'URL enregistrée de l'étape avec un faux membre (`essai: true`), signé comme un vrai
// appel ; la réponse est gardée à part (`webhookEssai*`).
export async function essayerWebhook(entree: { id: string }) {
  const { id } = lire(etapeIdSchema, entree);
  const e = await prisma.etapeAutomatisation.findUnique({
    where: { id },
    select: { id: true, action: true, config: true, webhookSecret: true, automatisation: { select: { id: true, nom: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } } },
  });
  if (!e) throw new ErreurAutomatisation(ETAPE_INTROUVABLE);
  if (e.action !== "APPELER_URL") throw new ErreurAutomatisation("Cette étape n’appelle pas d’URL.");
  const w = e.automatisation;
  if (!w.declencheur) throw new ErreurAutomatisation(`Choisissez d’abord le déclencheur${FINE}: l’essai l’envoie comme un vrai appel.`);
  const webhookUrl = typeof e.config === "object" && e.config && "webhookUrl" in e.config ? String(e.config.webhookUrl ?? "") : "";
  return appelerWebhookAutomatisation({
    automatisation: { id: w.id, nom: w.nom },
    etape: { id: e.id, webhookUrl, webhookSecret: e.webhookSecret },
    evenement: { id: `essai_${Date.now().toString(36)}`, type: w.declencheur, essai: true },
    membre: { id: "membre_essai", email: "membre.essai@exemple.invalid", nom: "Membre d’essai" },
    source: { type: SOURCE_DU_DECLENCHEUR[w.declencheur], id: sourceDe(w)?.id ?? null, nom: nomSource(w) },
    donnees: { essai: true },
  });
}

// ---------- Suppression d'un groupe d'accès ou d'un tag : effet sur les workflows ----------

export type WorkflowLie = { id: string; nom: string | null; libelle: string };

// Workflows qui utilisent un groupe d'accès ou un tag, pour la confirmation avant de le supprimer : ceux qu'il déclenche
// (supprimés avec lui), ceux qui deviendraient incomplets (désactivés s'ils étaient actifs, gardés pour être revus) et
// ceux qui le perdent seulement de leur audience, de leurs exclusions, d'une étape ou d'une condition.
export async function workflowsLies(cible: { genre: "groupe" | "etiquette"; id: string }) {
  const { genre, id } = cible;
  const lus = await prisma.automatisation.findMany({
    where:
      genre === "groupe"
        ? { OR: [{ groupeSourceId: id }, { audienceGroupes: { some: { id } } }, { etapes: { some: { groupes: { some: { id } } } } }] }
        : {
            OR: [
              { etiquetteSourceId: id },
              { audienceEtiquettes: { some: { id } } },
              { exclusionEtiquettes: { some: { id } } },
              { etapes: { some: { etiquettes: { some: { id } } } } },
            ],
          },
    orderBy: { createdAt: "asc" },
    select: CHAMPS_WORKFLOW,
  });
  const lie = (w: WorkflowLu): WorkflowLie => ({ id: w.id, nom: w.nom, libelle: libelleAutomatisation(w, nomSource(w)) });
  const supprimees: WorkflowLie[] = [];
  const desactivees: WorkflowLie[] = [];
  const modifiees: WorkflowLie[] = [];
  for (const w of lus) {
    if ((genre === "groupe" ? w.groupeSource?.id : w.etiquetteSource?.id) === id) {
      supprimees.push(lie(w));
      continue;
    }
    // Le même workflow, sans cet élément : incomplet ?
    const sans = <T extends { id: string }>(l: T[]) => l.filter((x) => x.id !== id);
    const sansLui: WorkflowLu = {
      ...w,
      audienceGroupes: genre === "groupe" ? sans(w.audienceGroupes) : w.audienceGroupes,
      audienceEtiquettes: genre === "etiquette" ? sans(w.audienceEtiquettes) : w.audienceEtiquettes,
      exclusionEtiquettes: genre === "etiquette" ? sans(w.exclusionEtiquettes) : w.exclusionEtiquettes,
      etapes: w.etapes.map((e) => ({ ...e, groupes: genre === "groupe" ? sans(e.groupes) : e.groupes, etiquettes: genre === "etiquette" ? sans(e.etiquettes) : e.etiquettes })),
    };
    if (w.active && decrireWorkflow(sansLui).problemes.length) desactivees.push(lie(w));
    else modifiees.push(lie(w));
  }
  return { supprimees, desactivees, modifiees };
}
export type WorkflowsLies = Awaited<ReturnType<typeof workflowsLies>>;

// Désactive les workflows devenus incomplets par une suppression (dans la transaction de la suppression)
export async function desactiverWorkflows(tx: Prisma.TransactionClient, ids: string[]) {
  if (ids.length) await tx.automatisation.updateMany({ where: { id: { in: ids } }, data: { active: false } });
}

// ---------- Suppression d'une leçon, d'un module, d'un live ou d'une formation : effet sur les workflows ----------

// Contenu qu'une suppression emporte : un module emporte ses leçons, une formation ses modules et leurs leçons.
export type ContenuSupprime = { genre: "lecon" | "module" | "live" | "formation"; id: string };

// Ce qui désigne ce contenu : comme source d'une automatisation, ou dans une étape (action, condition, objectif)
function designations({ genre, id }: ContenuSupprime): { source: Prisma.AutomatisationWhereInput; etape: Prisma.EtapeAutomatisationWhereInput } {
  switch (genre) {
    case "lecon":
      return { source: { leconSourceId: id }, etape: { leconId: id } };
    case "live":
      return { source: { liveSourceId: id }, etape: { liveId: id } };
    case "module":
      return { source: { OR: [{ moduleSourceId: id }, { leconSource: { moduleId: id } }] }, etape: { OR: [{ moduleId: id }, { lecon: { moduleId: id } }] } };
    case "formation":
      return {
        source: { OR: [{ formationSourceId: id }, { moduleSource: { formationId: id } }, { leconSource: { module: { formationId: id } } }] },
        etape: { OR: [{ formationId: id }, { module: { formationId: id } }, { lecon: { module: { formationId: id } } }] },
      };
  }
}

const CHAMPS_LIE = { id: true, nom: true, active: true, declencheur: true, delaiJours: true, ...CHAMPS_SOURCE } satisfies Prisma.AutomatisationSelect;

// Automatisations qui désignent ce contenu, lues à l'ouverture de la confirmation de sa suppression, puis relues dans la
// transaction de la suppression (après verrouillerContenu) pour l'appliquer :
// - `sources` partent de lui : la suppression est refusée (la clé étrangère RESTRICT d'une leçon ou d'un live le
//   refuserait de toute façon ; la cascade d'un module ou d'une formation emporterait l'automatisation et son historique) ;
// - `desactivees`, actives, ont une étape qui le désigne : désactivées dans la même transaction (leur étape deviendrait
//   « à compléter » et leurs membres finiraient en échec). Désactiver = pause : les exécutions en route y attendent ;
// - `enPause`, déjà inactives, ont une étape qui le désigne : elles gardent une étape à compléter.
export async function automatisationsDuContenu(contenu: ContenuSupprime, db: Prisma.TransactionClient = prisma) {
  const { source, etape } = designations(contenu);
  const parSource = await db.automatisation.findMany({ where: source, orderBy: { createdAt: "asc" }, select: CHAMPS_LIE });
  const dejaVues = parSource.map((w) => w.id);
  const parEtape = await db.automatisation.findMany({
    where: { etapes: { some: etape }, id: { notIn: dejaVues } },
    orderBy: { createdAt: "asc" },
    select: CHAMPS_LIE,
  });
  const lie = (w: (typeof parSource)[number]): WorkflowLie => ({ id: w.id, nom: w.nom, libelle: libelleAutomatisation(w, nomSource(w)) });
  return {
    sources: parSource.map(lie),
    desactivees: parEtape.filter((w) => w.active).map(lie),
    enPause: parEtape.filter((w) => !w.active).map(lie),
  };
}
export type AutomatisationsDuContenu = Awaited<ReturnType<typeof automatisationsDuContenu>>;

const TABLE_DU_CONTENU = { lecon: "Lecon", module: "Module", live: "Evenement", formation: "Formation" } as const;

// Verrou des lignes supprimées, pris en tête de la transaction de la suppression : une étape ou un déclencheur qui les
// désignerait entre-temps attend la fin de la suppression (la clé étrangère prend un verrou partagé sur la ligne visée),
// puis bute sur elle ; la relecture des automatisations liées est donc complète. Un module verrouille aussi ses leçons,
// une formation ses modules et leurs leçons.
export async function verrouillerContenu(tx: Prisma.TransactionClient, contenu: ContenuSupprime) {
  await tx.$executeRawUnsafe(`SELECT 1 FROM "${TABLE_DU_CONTENU[contenu.genre]}" WHERE id = $1 FOR UPDATE`, contenu.id);
  if (contenu.genre === "module") await tx.$executeRaw`SELECT 1 FROM "Lecon" WHERE "moduleId" = ${contenu.id} FOR UPDATE`;
  if (contenu.genre === "formation") {
    await tx.$executeRaw`SELECT 1 FROM "Module" WHERE "formationId" = ${contenu.id} FOR UPDATE`;
    await tx.$executeRaw`SELECT 1 FROM "Lecon" l JOIN "Module" m ON m.id = l."moduleId" WHERE m."formationId" = ${contenu.id} FOR UPDATE OF l`;
  }
}

const citerLiee = (a: WorkflowLie) => (a.nom ? guillemets(a.nom) : a.libelle);

// Refus d'une suppression qui emporterait une automatisation : « Cette leçon sert de déclencheur à l'automatisation « X » :
// changez-la d'abord. » L'écran le dit avec un lien vers chacune ; ce texte sert quand le refus vient de la transaction.
export function refusSuppressionSource(sujet: string, sources: WorkflowLie[]) {
  const plusieurs = sources.length > 1;
  return `${sujet} sert de déclencheur ${plusieurs ? "aux automatisations" : "à l’automatisation"} ${sources.map(citerLiee).join(", ")}${FINE}: ${plusieurs ? "changez-les" : "changez-la"} d’abord.`;
}

// Pour lib/etiquettes.ts : les workflows actifs lancés par un tag (ajouté, retiré) ou un groupe donné, avec ce que font
// leurs étapes (toutes branches confondues), pour savoir si poser un tag finit par envoyer un e-mail au membre.
export async function workflowsPourEmails() {
  const lus = await prisma.automatisation.findMany({
    where: { active: true, declencheur: { in: ["TAG_AJOUTE", "TAG_RETIRE", "ACCES_DONNE"] } },
    select: {
      declencheur: true,
      etiquetteSourceId: true,
      groupeSourceId: true,
      etapes: { where: { type: "ACTION" }, select: { action: true, config: true, groupes: { select: { id: true } }, etiquettes: { select: { id: true } } } },
    },
  });
  return lus;
}

