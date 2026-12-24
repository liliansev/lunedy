"use server";

import { updateTag } from "next/cache";
import { etiquetteQualiopiPublic } from "@/app/(public)/donnees";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { TypeLecon } from "@/generated/prisma/enums";
import {
  type AutomatisationsDuContenu,
  automatisationsDuContenu,
  desactiverWorkflows,
  refusSuppressionSource,
  verrouillerContenu,
  type WorkflowLie,
} from "@/lib/automatisations-admin";
import { contenuManquant, SANS_TRACE_ELEVE, slugFormationLibre, slugLeconLibre } from "@/lib/constructeur";
import { prisma } from "@/lib/db";
import { dateParis } from "@/lib/heure-paris";
import { marquerTerminee } from "@/lib/progression";
import { utilisateurCourant } from "@/lib/session";
import { memeVersion, MODIFIEE_AILLEURS } from "@/lib/version-contenu";
import { lieFichiers, reecrireLiensFichiers } from "@/lib/liens-fichiers";
import { guillemets } from "@/lib/typographie";
import { cleR2, copierObjet, listerPrefixe, r2Configure } from "@/lib/r2";
import {
  ajouterLeconSchema,
  ajouterModuleSchema,
  contenuSchema,
  creerFormationSchema,
  deplacerSchema,
  idSchema,
  messageFinModuleSchema,
  moduleOptionnelSchema,
  type MessageFinModuleInput,
  ouvertureModuleSchema,
  type OuvertureModuleInput,
  reglagesSchema,
  renommerSchema,
  slugifier,
  statutSchema,
  TITRE_PAR_TYPE,
  type CreerFormationInput,
  type ReglagesInput,
} from "@/lib/validations/formation";
import { enregistrerCompetencesSchema } from "@/lib/validations/jalon";
import { enregistrerEtapesSchema, etatChecklistSchema } from "@/lib/validations/checklist";
import { enregistrerQuestionsSchema } from "@/lib/validations/quiz";
import { enregistrerAtelierSchema } from "@/lib/validations/atelier";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
type Tx = Prisma.TransactionClient;

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const INTROUVABLE = { ok: false as const, erreur: "Cet élément n’existe plus. Rechargez la page." };
const OK = { ok: true as const, donnees: null };

async function estAdmin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN";
}

function premiereErreur(erreur: { issues: { message: string }[] }) {
  return { ok: false as const, erreur: erreur.issues[0]?.message ?? "Valeur invalide." };
}

// Deux onglets ou deux admins qui modifient la même formation passent l'un après l'autre :
// adresses uniques et positions sans doublon. Les adresses de formation sont uniques entre toutes les formations.
async function verrou(tx: Tx, cle: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cle}))`;
}
const VERROU_ADRESSES = "formations:adresses";

// Une adresse change avec le titre tant que le contenu n'a jamais été publié et qu'elle n'a pas été personnalisée.
function adresseSuitLeTitre(slug: string, ancienTitre: string, publieeLe: Date | null) {
  if (publieeLe) return false;
  const base = slugifier(ancienTitre);
  return slug === base || new RegExp(`^${base}-\\d+$`).test(slug);
}

function adressePrise(erreur: unknown) {
  return erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002";
}

// ——— Formation

export async function creerFormation(entree: CreerFormationInput): Promise<Resultat<{ id: string }>> {
  const v = creerFormationSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { titre, tags } = v.data;
  const tagsConnus = await prisma.tag.count({ where: { cle: { in: tags } } });
  if (tagsConnus !== new Set(tags).size) return { ok: false, erreur: "Un groupe d’accès choisi n’existe plus. Rechargez la page." };
  const formation = await prisma.$transaction(async (tx) => {
    await verrou(tx, VERROU_ADRESSES);
    const position = (await tx.formation.aggregate({ _max: { position: true } }))._max.position ?? 0;
    return tx.formation.create({
      data: {
        titre,
        slug: await slugFormationLibre(titre, undefined, tx),
        position: position + 1,
        tags: { connect: tags.map((cle) => ({ cle })) },
        modules: { create: { titre: "Module 1", position: 1 } },
      },
      select: { id: true },
    });
  });
  return { ok: true, donnees: formation };
}

export async function renommerFormation(entree: { id: string; titre: string }): Promise<Resultat<{ slug: string }>> {
  const v = renommerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, VERROU_ADRESSES);
    const formation = await tx.formation.findUnique({ where: { id: v.data.id }, select: { titre: true, slug: true, publieeLe: true } });
    if (!formation) return INTROUVABLE;
    const slug = adresseSuitLeTitre(formation.slug, formation.titre, formation.publieeLe)
      ? await slugFormationLibre(v.data.titre, v.data.id, tx)
      : formation.slug;
    await tx.formation.update({ where: { id: v.data.id }, data: { titre: v.data.titre, slug } });
    return { ok: true as const, donnees: { slug } };
  });
}

// Publier une formation sans leçon publiée ni groupe d'accès montrerait aux élèves une coquille vide, ou à personne.
export async function changerStatutFormation(entree: { id: string; statut: "BROUILLON" | "PUBLIEE" }): Promise<Resultat> {
  const v = statutSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formation = await prisma.formation.findUnique({
    where: { id: v.data.id },
    select: { publieeLe: true, _count: { select: { tags: true } }, modules: { select: { _count: { select: { lecons: { where: { statut: "PUBLIEE" } } } } } } },
  });
  if (!formation) return INTROUVABLE;
  if (v.data.statut === "PUBLIEE") {
    if (!formation.modules.some((m) => m._count.lecons > 0)) return { ok: false, erreur: "Publiez au moins une leçon avant de publier la formation." };
    if (!formation._count.tags)
      return { ok: false, erreur: "Choisissez au moins un groupe d’accès dans Réglages : sans groupe, aucun élève ne verrait la formation." };
  }
  await prisma.formation.update({
    where: { id: v.data.id },
    data: { statut: v.data.statut, ...(v.data.statut === "PUBLIEE" && !formation.publieeLe ? { publieeLe: new Date() } : {}) },
  });
  // Page publique de programme (Qualiopi) : une formation dépubliée disparaît aussitôt
  updateTag(etiquetteQualiopiPublic());
  return OK;
}

// Même règle que la publication (changerStatutFormation) : une formation publiée garde au moins un groupe d'accès (R-ADM-2).
const SANS_TAG_PUBLIEE =
  "Une formation publiée garde au moins un groupe d’accès : sans groupe, aucun élève ne la verrait. Repassez-la en brouillon pour tout retirer.";

export async function enregistrerReglages(entree: ReglagesInput): Promise<Resultat> {
  const v = reglagesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  // Le message de fin de la formation se règle dans sa fenêtre (enregistrerMessageFinFormation), pas ici : ce
  // formulaire, enregistré à chaque champ quitté, l'écraserait sinon avec la valeur chargée avec la page.
  const { id, slug, sousTitre, description, motTitre, surtitre, ordreImpose, tags } = v.data;
  const tagsConnus = await prisma.tag.count({ where: { cle: { in: tags } } });
  if (tagsConnus !== new Set(tags).size) return { ok: false, erreur: "Un groupe d’accès choisi n’existe plus. Rechargez la page." };
  try {
    return await prisma.$transaction(async (tx) => {
      await verrou(tx, VERROU_ADRESSES);
      if (!tags.length) {
        const statut = await tx.formation.findUnique({ where: { id }, select: { statut: true } });
        if (statut?.statut === "PUBLIEE") return { ok: false as const, erreur: SANS_TAG_PUBLIEE };
      }
      const prise = await tx.formation.count({ where: { slug, id: { not: id } } });
      if (prise) return { ok: false as const, erreur: `L’adresse « ${slug} » est déjà prise par une autre formation.` };
      const { count } = await tx.formation.updateMany({
        where: { id },
        data: {
          slug,
          sousTitre: sousTitre || null,
          description: description || null,
          motTitre: motTitre || null,
          surtitre: surtitre || null,
          ordreImpose,
        },
      });
      if (!count) return INTROUVABLE;
      await tx.formation.update({ where: { id }, data: { tags: { set: tags.map((cle) => ({ cle })) } } });
      return OK;
    });
  } catch (erreur) {
    if (adressePrise(erreur)) return { ok: false, erreur: `L’adresse « ${slug} » est déjà prise par une autre formation.` };
    throw erreur;
  }
}

// ——— Modules

export async function ajouterModule(entree: { formationId: string }): Promise<Resultat<{ id: string }>> {
  const v = ajouterModuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${v.data.formationId}`);
    const existe = await tx.formation.count({ where: { id: v.data.formationId } });
    if (!existe) return INTROUVABLE;
    const { _max, _count } = await tx.module.aggregate({ where: { formationId: v.data.formationId }, _max: { position: true }, _count: true });
    const cree = await tx.module.create({
      data: { formationId: v.data.formationId, titre: `Module ${_count + 1}`, position: (_max.position ?? 0) + 1 },
      select: { id: true },
    });
    return { ok: true as const, donnees: cree };
  });
}

export async function renommerModule(entree: { id: string; titre: string }): Promise<Resultat> {
  const v = renommerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { count } = await prisma.module.updateMany({ where: { id: v.data.id }, data: { titre: v.data.titre } });
  return count ? OK : INTROUVABLE;
}

// Module optionnel (bonus, 2026-12-13) : l'élève peut le passer ; ses leçons ne comptent plus dans le total de la
// formation (pourcentage, formation terminée, attestation de fin) et ne ferment plus la suite. Rien n'est envoyé ni
// recalculé après coup : un élève qui n'avait plus que ce module à faire voit sa formation terminée, sans e-mail de fin.
export async function reglerModuleOptionnel(entree: { id: string; optionnel: boolean }): Promise<Resultat> {
  const v = moduleOptionnelSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { count } = await prisma.module.updateMany({ where: { id: v.data.id }, data: { optionnel: v.data.optionnel } });
  return count ? OK : INTROUVABLE;
}

export async function reglerOuvertureModule(entree: OuvertureModuleInput): Promise<Resultat> {
  const v = ouvertureModuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const r = v.data;
  const data =
    r.mode === "jours"
      ? { ouvertureJours: r.jours, ouvertureLe: null }
      : r.mode === "date"
        ? { ouvertureJours: null, ouvertureLe: dateParis(r.date, "00:00") }
        : { ouvertureJours: null, ouvertureLe: null };
  const { count } = await prisma.module.updateMany({ where: { id: r.id }, data });
  return count ? OK : INTROUVABLE;
}

// Message de fin du module (lib/fin.ts) : vide, aucun e-mail ne part. Il part tel qu'il est au moment de l'envoi, aux
// élèves qui finiront le module ensuite ; ceux qui l'ont déjà terminé ne reçoivent rien.
export async function enregistrerMessageFinModule(entree: MessageFinModuleInput): Promise<Resultat> {
  const v = messageFinModuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  try {
    const { count } = await prisma.module.updateMany({ where: { id: v.data.id }, data: { messageFin: v.data.messageFin || null } });
    return count ? OK : INTROUVABLE;
  } catch (erreur) {
    console.error(`[formations] message de fin du module ${v.data.id} non enregistré`, erreur);
    return { ok: false, erreur: "Le message de fin n’a pas été enregistré. Réessayez dans un instant." };
  }
}

export async function deplacerModule(entree: { id: string; sens: -1 | 1 }): Promise<Resultat> {
  const v = deplacerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const cible = await prisma.module.findUnique({ where: { id: v.data.id }, select: { formationId: true } });
  if (!cible) return INTROUVABLE;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${cible.formationId}`);
    const mod = await tx.module.findUnique({ where: { id: v.data.id }, select: { formationId: true, position: true } });
    if (!mod) return INTROUVABLE;
    const voisin = await tx.module.findFirst({
      where: { formationId: mod.formationId, position: v.data.sens < 0 ? { lt: mod.position } : { gt: mod.position } },
      orderBy: { position: v.data.sens < 0 ? "desc" : "asc" },
      select: { id: true, position: true },
    });
    if (!voisin) return OK;
    await tx.module.update({ where: { id: v.data.id }, data: { position: voisin.position } });
    await tx.module.update({ where: { id: voisin.id }, data: { position: mod.position } });
    return OK;
  });
}

// Suppression d'une leçon ou d'un module et automatisations (lib/automatisations-admin.ts, automatisationsDuContenu) :
// refusée tant qu'une automatisation part de lui (refus qui les nomme ; la cascade l'emporterait avec son historique) ;
// celles, actives, dont une étape le désigne sont désactivées dans la même transaction (pause : leurs exécutions en route
// attendent la réactivation). Lu à l'ouverture de la confirmation, relu sous verrou au moment de supprimer.
type Suppression = Resultat<{ desactivees: WorkflowLie[] }>;
// Suppression refusée au dernier moment (trace d'élève, leçon ajoutée) : annule la transaction, désactivations comprises.
class SuppressionRefusee extends Error {}
const RELIEE_ENTRE_TEMPS = { ok: false as const, erreur: "Une automatisation vient d’être reliée à cet élément. Rechargez la page." };
const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);
const MODULE_NON_VIDE = { ok: false as const, erreur: "Ce module contient des leçons : supprimez-les d’abord." };

export async function usageLecon(entree: { id: string }): Promise<Resultat<AutomatisationsDuContenu>> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return { ok: true, donnees: await automatisationsDuContenu({ genre: "lecon", id: v.data.id }) };
}

export async function usageModule(entree: { id: string }): Promise<Resultat<AutomatisationsDuContenu>> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return { ok: true, donnees: await automatisationsDuContenu({ genre: "module", id: v.data.id }) };
}

// Un module ne se supprime que vide : supprimer ses leçons effacerait la progression des élèves.
export async function supprimerModule(entree: { id: string }): Promise<Suppression> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const contenu = { genre: "module", id: v.data.id } as const;
  try {
    return await prisma.$transaction(async (tx) => {
      await verrouillerContenu(tx, contenu);
      const mod = await tx.module.findUnique({ where: { id: v.data.id }, select: { _count: { select: { lecons: true } } } });
      if (!mod) return INTROUVABLE;
      if (mod._count.lecons) return MODULE_NON_VIDE;
      const lies = await automatisationsDuContenu(contenu, tx);
      if (lies.sources.length) return { ok: false as const, erreur: refusSuppressionSource("Ce module", lies.sources) };
      await desactiverWorkflows(
        tx,
        lies.desactivees.map((a) => a.id),
      );
      const { count } = await tx.module.deleteMany({ where: { id: v.data.id, lecons: { none: {} } } });
      if (!count) throw new SuppressionRefusee();
      return { ok: true as const, donnees: { desactivees: lies.desactivees } };
    });
  } catch (erreur) {
    if (erreur instanceof SuppressionRefusee) return (await prisma.module.count({ where: { id: v.data.id } })) ? MODULE_NON_VIDE : INTROUVABLE;
    if (codePrisma(erreur) === "P2003") return RELIEE_ENTRE_TEMPS;
    throw erreur;
  }
}

// ——— Leçons

async function formationDuModule(moduleId: string) {
  return (await prisma.module.findUnique({ where: { id: moduleId }, select: { formationId: true } }))?.formationId ?? null;
}

async function formationDeLaLecon(leconId: string) {
  return (await prisma.lecon.findUnique({ where: { id: leconId }, select: { module: { select: { formationId: true } } } }))?.module.formationId ?? null;
}

export async function ajouterLecon(entree: { moduleId: string; type: TypeLecon }): Promise<Resultat<{ id: string }>> {
  const v = ajouterLeconSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formationId = await formationDuModule(v.data.moduleId);
  if (!formationId) return INTROUVABLE;
  const titre = TITRE_PAR_TYPE[v.data.type];
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${formationId}`);
    const { _max } = await tx.lecon.aggregate({ where: { moduleId: v.data.moduleId }, _max: { position: true } });
    const cree = await tx.lecon.create({
      data: {
        moduleId: v.data.moduleId,
        type: v.data.type,
        titre,
        slug: await slugLeconLibre(formationId, titre, undefined, tx),
        position: (_max.position ?? 0) + 1,
      },
      select: { id: true },
    });
    return { ok: true as const, donnees: cree };
  });
}

export async function renommerLecon(entree: { id: string; titre: string }): Promise<Resultat> {
  const v = renommerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formationId = await formationDeLaLecon(v.data.id);
  if (!formationId) return INTROUVABLE;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${formationId}`);
    const lecon = await tx.lecon.findUnique({ where: { id: v.data.id }, select: { titre: true, slug: true, publieeLe: true } });
    if (!lecon) return INTROUVABLE;
    const slug = adresseSuitLeTitre(lecon.slug, lecon.titre, lecon.publieeLe) ? await slugLeconLibre(formationId, v.data.titre, v.data.id, tx) : lecon.slug;
    await tx.lecon.update({ where: { id: v.data.id }, data: { titre: v.data.titre, slug } });
    return OK;
  });
}

export async function changerStatutLecon(entree: { id: string; statut: "BROUILLON" | "PUBLIEE" }): Promise<Resultat> {
  const v = statutSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const lecon = await prisma.lecon.findUnique({ where: { id: v.data.id }, select: { type: true, videoCle: true, vimeoId: true, donnees: true, publieeLe: true } });
  if (!lecon) return INTROUVABLE;
  const manque = v.data.statut === "PUBLIEE" ? contenuManquant(lecon) : null;
  if (manque) return { ok: false, erreur: manque };
  await prisma.lecon.update({
    where: { id: v.data.id },
    data: { statut: v.data.statut, ...(v.data.statut === "PUBLIEE" && !lecon.publieeLe ? { publieeLe: new Date() } : {}) },
  });
  return OK;
}

export async function deplacerLecon(entree: { id: string; sens: -1 | 1 }): Promise<Resultat> {
  const v = deplacerSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formationId = await formationDeLaLecon(v.data.id);
  if (!formationId) return INTROUVABLE;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${formationId}`);
    const lecon = await tx.lecon.findUnique({ where: { id: v.data.id }, select: { moduleId: true, position: true } });
    if (!lecon) return INTROUVABLE;
    const voisine = await tx.lecon.findFirst({
      where: { moduleId: lecon.moduleId, position: v.data.sens < 0 ? { lt: lecon.position } : { gt: lecon.position } },
      orderBy: { position: v.data.sens < 0 ? "desc" : "asc" },
      select: { id: true, position: true },
    });
    if (!voisine) return OK;
    await tx.lecon.update({ where: { id: v.data.id }, data: { position: voisine.position } });
    await tx.lecon.update({ where: { id: voisine.id }, data: { position: lecon.position } });
    return OK;
  });
}

// Suppression atomique : rien n'est effacé si un élève a laissé la moindre trace entre-temps (la cascade l'effacerait), ni si
// une automatisation part de cette leçon ; celles dont une étape la désigne sont désactivées (voir supprimerModule).
export async function supprimerLecon(entree: { id: string }): Promise<Suppression> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const contenu = { genre: "lecon", id: v.data.id } as const;
  try {
    return await prisma.$transaction(async (tx) => {
      await verrouillerContenu(tx, contenu);
      const lies = await automatisationsDuContenu(contenu, tx);
      if (lies.sources.length) return { ok: false as const, erreur: refusSuppressionSource("Cette leçon", lies.sources) };
      await desactiverWorkflows(
        tx,
        lies.desactivees.map((a) => a.id),
      );
      const { count } = await tx.lecon.deleteMany({ where: { id: v.data.id, ...SANS_TRACE_ELEVE } });
      if (!count) throw new SuppressionRefusee();
      return { ok: true as const, donnees: { desactivees: lies.desactivees } };
    });
  } catch (erreur) {
    if (erreur instanceof SuppressionRefusee) {
      const existe = await prisma.lecon.count({ where: { id: v.data.id } });
      return existe
        ? { ok: false, erreur: "Des élèves ont déjà suivi cette leçon : repassez-la en brouillon pour la cacher, leur progression sera gardée." }
        : INTROUVABLE;
    }
    if (codePrisma(erreur) === "P2003") return RELIEE_ENTRE_TEMPS;
    throw erreur;
  }
}

// Contrôle de version des contenus : l'éditeur envoie la version d'où il part (`version`, la valeur en base telle qu'il
// l'a reçue) ; sous le verrou de la leçon, une base qui a changé entre-temps (autre onglet, autre administrateur) refuse
// l'écriture au lieu d'écraser en silence. La réponse rend la nouvelle version.
type AvecVersion = { version?: unknown };
const CONFLIT = { ok: false as const, erreur: MODIFIEE_AILLEURS, conflit: true as const };

export async function enregistrerContenu(entree: { id: string; contenuMd: string } & AvecVersion): Promise<Resultat<{ version: string | null }>> {
  const v = contenuSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const contenuMd = v.data.contenuMd || null;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `lecon:${v.data.id}`);
    const lecon = await tx.lecon.findUnique({ where: { id: v.data.id }, select: { contenuMd: true } });
    if (!lecon) return INTROUVABLE;
    if (!memeVersion(lecon.contenuMd, entree.version)) return CONFLIT;
    await tx.lecon.update({ where: { id: v.data.id }, data: { contenuMd } });
    return { ok: true as const, donnees: { version: contenuMd } };
  });
}

// ——— Questions de quiz et étapes de check-list

export async function enregistrerQuestionsQuiz(entree: { id: string; questions: unknown[] } & AvecVersion): Promise<Resultat<{ version: unknown }>> {
  const v = enregistrerQuestionsSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { id, questions } = v.data;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `lecon:${id}`);
    const lecon = await tx.lecon.findUnique({ where: { id }, select: { type: true, donnees: true } });
    if (!lecon) return INTROUVABLE;
    if (lecon.type !== "QUIZ") return { ok: false as const, erreur: "Cette leçon n’est pas un quiz. Rechargez la page." };
    if (!memeVersion(lecon.donnees, entree.version)) return CONFLIT;
    const ecrit = await tx.lecon.update({ where: { id }, data: { donnees: { questions } }, select: { donnees: true } });
    return { ok: true as const, donnees: { version: ecrit.donnees as unknown } };
  });
}

// Les cases des élèves désignent des identifiants d'étape : déplacer ou renommer ne les touche pas.
// Supprimer une étape peut compléter la liste d'un élève qui avait coché toutes les autres : sa leçon est validée.
export async function enregistrerEtapesChecklist(
  entree: { id: string; elements: { id: string; texte: string }[] } & AvecVersion,
): Promise<Resultat<{ version: unknown }>> {
  const v = enregistrerEtapesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { id, elements } = v.data;
  const resultat = await prisma.$transaction(async (tx) => {
    await verrou(tx, `lecon:${id}`);
    const lecon = await tx.lecon.findUnique({ where: { id }, select: { type: true, moduleId: true, donnees: true } });
    if (!lecon) return INTROUVABLE;
    if (lecon.type !== "CHECKLIST") return { ok: false as const, erreur: "Cette leçon n’est pas une check-list. Rechargez la page." };
    if (!memeVersion(lecon.donnees, entree.version)) return CONFLIT;
    const ecrit = await tx.lecon.update({ where: { id }, data: { donnees: { elements } }, select: { donnees: true } });
    const enCours = await tx.progression.findMany({ where: { leconId: id, statut: { not: "TERMINEE" } }, select: { userId: true, etat: true } });
    const completes = enCours.flatMap((p) => {
      const etat = etatChecklistSchema.safeParse(p.etat);
      return etat.success && elements.every((e) => etat.data.coches.includes(e.id)) ? [p.userId] : [];
    });
    return { ok: true as const, moduleId: lecon.moduleId, completes, version: ecrit.donnees as unknown };
  });
  if (!resultat.ok) return resultat;
  // Validée par l'administration, pas par l'élève : aucun message de fin ne part (lib/progression.ts).
  for (const userId of resultat.completes) await marquerTerminee(userId, { id, moduleId: resultat.moduleId }, { messagesFin: false });
  return { ok: true, donnees: { version: resultat.version } };
}

// ——— Atelier : consigne détaillée et correction type

export async function enregistrerAtelier(entree: {
  id: string;
  objectif: string;
  duree: string;
  livrable: string;
  etapes: string[];
  verifications: string[];
  correctionMd: string;
  version?: unknown;
}): Promise<Resultat<{ version: unknown }>> {
  const v = enregistrerAtelierSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { id, ...donnees } = v.data;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `lecon:${id}`);
    const lecon = await tx.lecon.findUnique({ where: { id }, select: { type: true, donnees: true } });
    if (!lecon) return INTROUVABLE;
    if (lecon.type !== "ATELIER") return { ok: false as const, erreur: "Cette leçon n’est pas un atelier. Rechargez la page." };
    if (!memeVersion(lecon.donnees, entree.version)) return CONFLIT;
    const ecrit = await tx.lecon.update({ where: { id }, data: { donnees }, select: { donnees: true } });
    return { ok: true as const, donnees: { version: ecrit.donnees as unknown } };
  });
}

// ——— Jalon : compétences acquises à ce point du parcours

// Une liste vide est permise : un jalon sans compétences reste publiable (`contenuManquant` ne le bloque pas).
export async function enregistrerCompetencesJalon(entree: { id: string; competences: string[] } & AvecVersion): Promise<Resultat<{ version: unknown }>> {
  const v = enregistrerCompetencesSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { id, competences } = v.data;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `lecon:${id}`);
    const lecon = await tx.lecon.findUnique({ where: { id }, select: { type: true, donnees: true } });
    if (!lecon) return INTROUVABLE;
    if (lecon.type !== "JALON") return { ok: false as const, erreur: "Cette leçon n’est pas un jalon. Rechargez la page." };
    if (!memeVersion(lecon.donnees, entree.version)) return CONFLIT;
    const ecrit = await tx.lecon.update({ where: { id }, data: { donnees: competences.length ? { competences } : Prisma.DbNull }, select: { donnees: true } });
    return { ok: true as const, donnees: { version: ecrit.donnees as unknown } };
  });
}

// ——— Déplacements « Déplacer vers… », publication groupée, messages de fin, copie et suppression d'une formation

const idsSchema = z.array(z.string().min(1).max(40)).max(500);
const deplacerLeconVersSchema = z.object({ id: z.string().min(1).max(40), moduleId: z.string().min(1).max(40), position: z.number().int().min(1).max(10_000) });
const deplacerModuleVersSchema = z.object({ id: z.string().min(1).max(40), position: z.number().int().min(1).max(10_000) });
const publierLotSchema = z.union([z.object({ formationId: z.string().min(1).max(40) }), z.object({ moduleId: z.string().min(1).max(40) })]);
const annulerLotSchema = z.object({ ids: idsSchema.min(1), premieres: idsSchema });

// Renumérote 1, 2, 3… dans l'ordre donné ; n'écrit que les positions qui changent.
async function renumeroter(tx: Tx, table: "lecon" | "module", ordre: { id: string; position: number }[]) {
  for (const [i, e] of ordre.entries()) {
    if (e.position === i + 1) continue;
    if (table === "lecon") await tx.lecon.update({ where: { id: e.id }, data: { position: i + 1 } });
    else await tx.module.update({ where: { id: e.id }, data: { position: i + 1 } });
  }
}

// Une leçon va dans un module de la même formation, à une position (1 = en tête ; au-delà de la fin, en dernier).
// L'identifiant ne change pas : progression, commentaires et notes des élèves la suivent. Son adresse non plus (unique
// dans toute la formation).
export async function deplacerLeconVers(entree: { id: string; moduleId: string; position: number }): Promise<Resultat> {
  const v = deplacerLeconVersSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formationId = await formationDeLaLecon(v.data.id);
  if (!formationId) return INTROUVABLE;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${formationId}`);
    const [lecon, cible] = await Promise.all([
      tx.lecon.findUnique({ where: { id: v.data.id }, select: { moduleId: true } }),
      tx.module.findUnique({ where: { id: v.data.moduleId }, select: { formationId: true } }),
    ]);
    if (!lecon || !cible) return INTROUVABLE;
    if (cible.formationId !== formationId) return { ok: false as const, erreur: "Ce module appartient à une autre formation. Rechargez la page." };
    const ordre = { orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }], select: { id: true, position: true } };
    const autres = (await tx.lecon.findMany({ where: { moduleId: v.data.moduleId }, ...ordre })).filter((l) => l.id !== v.data.id);
    const index = Math.min(v.data.position - 1, autres.length);
    if (lecon.moduleId !== v.data.moduleId) await tx.lecon.update({ where: { id: v.data.id }, data: { moduleId: v.data.moduleId, position: 0 } });
    await renumeroter(tx, "lecon", [...autres.slice(0, index), { id: v.data.id, position: -1 }, ...autres.slice(index)]);
    if (lecon.moduleId !== v.data.moduleId) await renumeroter(tx, "lecon", await tx.lecon.findMany({ where: { moduleId: lecon.moduleId }, ...ordre }));
    return OK;
  });
}

// Un module va à une position dans sa formation (1 = en tête).
export async function deplacerModuleVers(entree: { id: string; position: number }): Promise<Resultat> {
  const v = deplacerModuleVersSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const cible = await prisma.module.findUnique({ where: { id: v.data.id }, select: { formationId: true } });
  if (!cible) return INTROUVABLE;
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${cible.formationId}`);
    const modules = await tx.module.findMany({
      where: { formationId: cible.formationId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, position: true },
    });
    const moi = modules.find((m) => m.id === v.data.id);
    if (!moi) return INTROUVABLE;
    const autres = modules.filter((m) => m.id !== v.data.id);
    const index = Math.min(v.data.position - 1, autres.length);
    await renumeroter(tx, "module", [...autres.slice(0, index), { ...moi, position: -1 }, ...autres.slice(index)]);
    return OK;
  });
}

// Publie d'un coup les leçons en brouillon qui ont leur contenu (vidéo prête, questions, étapes, consigne), dans un
// module ou dans toute la formation. Rend ce qui a été publié, pour « Annuler » : `premieres` sont celles publiées pour
// la première fois (leur adresse se fige à la publication ; l'annulation la libère à nouveau).
export async function publierLeconsPretes(entree: { formationId: string } | { moduleId: string }): Promise<Resultat<{ ids: string[]; premieres: string[] }>> {
  const v = publierLotSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const formationId = "formationId" in v.data ? v.data.formationId : await formationDuModule(v.data.moduleId);
  if (!formationId) return INTROUVABLE;
  const portee = "moduleId" in v.data ? { moduleId: v.data.moduleId } : { module: { formationId } };
  return prisma.$transaction(async (tx) => {
    await verrou(tx, `formation:${formationId}`);
    const brouillons = await tx.lecon.findMany({
      where: { ...portee, statut: "BROUILLON" },
      select: { id: true, type: true, videoCle: true, vimeoId: true, donnees: true, publieeLe: true },
    });
    const pretes = brouillons.filter((l) => contenuManquant(l) === null);
    if (!pretes.length) return { ok: false as const, erreur: "Aucune leçon prête à publier : il leur manque encore leur contenu." };
    const ids = pretes.map((l) => l.id);
    const premieres = pretes.filter((l) => !l.publieeLe).map((l) => l.id);
    await tx.lecon.updateMany({ where: { id: { in: ids } }, data: { statut: "PUBLIEE" } });
    if (premieres.length) await tx.lecon.updateMany({ where: { id: { in: premieres } }, data: { publieeLe: new Date() } });
    return { ok: true as const, donnees: { ids, premieres } };
  });
}

// « Annuler » d'une publication groupée : les leçons repassent en brouillon, et celles publiées pour la première fois
// retrouvent une adresse qui suit leur titre.
// Rend le nombre de leçons vraiment remises en brouillon : une leçon supprimée ou déjà repassée en brouillon entre-temps
// ne compte pas, et l'écran le dit (« 10 leçons sur 12 remises en brouillon »).
export async function annulerPublicationLot(entree: { ids: string[]; premieres: string[] }): Promise<Resultat<{ remises: number; demandees: number }>> {
  const v = annulerLotSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const premieres = v.data.premieres.filter((id) => v.data.ids.includes(id));
  return prisma.$transaction(async (tx) => {
    // L'adresse ne se libère que pour les leçons encore publiées, avant leur passage en brouillon.
    await tx.lecon.updateMany({ where: { id: { in: premieres }, statut: "PUBLIEE" }, data: { publieeLe: null } });
    const { count } = await tx.lecon.updateMany({ where: { id: { in: v.data.ids }, statut: "PUBLIEE" }, data: { statut: "BROUILLON" } });
    return { ok: true as const, donnees: { remises: count, demandees: v.data.ids.length } };
  });
}

// Message de fin de la formation, réglé comme celui d'un module (même fenêtre, même aperçu).
export async function enregistrerMessageFinFormation(entree: MessageFinModuleInput): Promise<Resultat> {
  const v = messageFinModuleSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  try {
    const { count } = await prisma.formation.updateMany({ where: { id: v.data.id }, data: { messageFin: v.data.messageFin || null } });
    return count ? OK : INTROUVABLE;
  } catch (erreur) {
    console.error(`[formations] message de fin de la formation ${v.data.id} non enregistré`, erreur);
    return { ok: false, erreur: "Le message de fin n’a pas été enregistré. Réessayez dans un instant." };
  }
}

// Copie d'une formation, en brouillon : réglages, groupes d'accès, modules et leçons (contenu, questions, étapes,
// consignes), toutes en brouillon. Les vidéos ne sont pas recopiées : leurs fichiers appartiennent à la leçon d'origine
// (remplacer la vidéo de la copie effacerait ceux de l'original), les leçons vidéo de la copie sont à préparer.
// Les fichiers joints (`lecons/<leçon>/…` sur R2, liés par `/api/lecons/<leçon>/fichiers/<nom>`) sont copiés sous le
// nouvel identifiant de chaque leçon, et ses liens réécrits (texte, corrigé type, explications…) : la copie ne dépend
// plus de l'accès à l'original, et ses « Ressources » se lisent. Une copie de fichier qui échoue est comptée et dite.
export async function dupliquerFormation(entree: {
  id: string;
}): Promise<Resultat<{ id: string; fichiersCopies: number; fichiersNonCopies: number; leconsSansFichiers: number }>> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const source = await prisma.formation.findUnique({
    where: { id: v.data.id },
    select: {
      titre: true,
      sousTitre: true,
      description: true,
      motTitre: true,
      surtitre: true,
      ordreImpose: true,
      messageFin: true,
      tags: { select: { cle: true } },
      modules: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          titre: true,
          ouvertureJours: true,
          ouvertureLe: true,
          messageFin: true,
          optionnel: true,
          lecons: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { id: true, slug: true, titre: true, type: true, contenuMd: true, donnees: true },
          },
        },
      },
    },
  });
  if (!source) return INTROUVABLE;
  const titre = `${source.titre} (copie)`.slice(0, 160);
  // Leçons copiées dont le texte ou les données lient des fichiers joints : ancien et nouvel identifiant.
  const aCopier: { ancien: string; nouveau: string }[] = [];
  const copie = await prisma.$transaction(
    async (tx) => {
      await verrou(tx, VERROU_ADRESSES);
      const position = (await tx.formation.aggregate({ _max: { position: true } }))._max.position ?? 0;
      const formation = await tx.formation.create({
        data: {
          titre,
          slug: await slugFormationLibre(titre, undefined, tx),
          position: position + 1,
          sousTitre: source.sousTitre,
          description: source.description,
          motTitre: source.motTitre,
          surtitre: source.surtitre,
          ordreImpose: source.ordreImpose,
          messageFin: source.messageFin,
          tags: { connect: source.tags },
        },
        select: { id: true },
      });
      for (const [i, m] of source.modules.entries()) {
        const moduleCree = await tx.module.create({
          data: {
            formationId: formation.id,
            titre: m.titre,
            position: i + 1,
            ouvertureJours: m.ouvertureJours,
            ouvertureLe: m.ouvertureLe,
            messageFin: m.messageFin,
            optionnel: m.optionnel,
          },
          select: { id: true },
        });
        for (const [j, l] of m.lecons.entries()) {
          const cree = await tx.lecon.create({
            data: { moduleId: moduleCree.id, slug: l.slug, titre: l.titre, type: l.type, position: j + 1 },
            select: { id: true },
          });
          const lie = lieFichiers(l.contenuMd, l.id) || lieFichiers(l.donnees, l.id);
          if (lie) aCopier.push({ ancien: l.id, nouveau: cree.id });
          await tx.lecon.update({
            where: { id: cree.id },
            data: {
              contenuMd: lie ? reecrireLiensFichiers(l.contenuMd, l.id, cree.id) : l.contenuMd,
              donnees: (lie ? reecrireLiensFichiers(l.donnees, l.id, cree.id) : l.donnees) ?? Prisma.DbNull,
            },
          });
        }
      }
      return formation;
    },
    { timeout: 30_000 },
  );

  // Après la transaction (une copie R2 ne s'annule pas) : fichiers de chaque leçon, côté R2.
  let fichiersCopies = 0;
  let fichiersNonCopies = 0;
  let leconsSansFichiers = 0;
  for (const { ancien, nouveau } of aCopier) {
    if (!r2Configure) {
      leconsSansFichiers++;
      continue;
    }
    try {
      const prefixe = cleR2(`lecons/${ancien}/`);
      for (const cle of await listerPrefixe(prefixe)) {
        try {
          await copierObjet(cle, cleR2(`lecons/${nouveau}/${cle.slice(prefixe.length)}`));
          fichiersCopies++;
        } catch (erreur) {
          fichiersNonCopies++;
          console.error(`[formations] copie : fichier ${cle} non copié vers la leçon ${nouveau}`, erreur);
        }
      }
    } catch (erreur) {
      leconsSansFichiers++;
      console.error(`[formations] copie : fichiers de la leçon ${ancien} non listés`, erreur);
    }
  }
  return { ok: true, donnees: { id: copie.id, fichiersCopies, fichiersNonCopies, leconsSansFichiers } };
}

// Suppression d'une formation, seulement si elle n'a jamais été publiée et qu'elle ne porte aucune trace : ni trace
// d'élève sur ses leçons (progression, question, note, quiz, dépôt, rediffusion d'un live), ni message de fin parti, ni
// automatisation qui la désigne, elle, l'un de ses modules ou l'une de ses leçons, comme source ou dans une étape (la
// cascade supprimerait le workflow ; une étape deviendrait « à compléter ») : le refus les nomme. Rien n'est effacé si
// l'une de ces conditions change entre-temps : tout se vérifie dans la transaction, sous le verrou des adresses et celui
// de ses lignes (verrouillerContenu).
export async function supprimerFormation(entree: { id: string }): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  try {
    return await prisma.$transaction(async (tx) => {
      await verrou(tx, VERROU_ADRESSES);
      await verrou(tx, `formation:${v.data.id}`);
      await verrouillerContenu(tx, { genre: "formation", id: v.data.id });
      const formation = await tx.formation.findUnique({
        where: { id: v.data.id },
        select: {
          publieeLe: true,
          _count: { select: { messagesFin: true } },
          modules: { select: { lecons: { where: { NOT: SANS_TRACE_ELEVE }, select: { id: true }, take: 1 } } },
        },
      });
      if (!formation) return INTROUVABLE;
      if (formation.publieeLe)
        return { ok: false as const, erreur: "Cette formation a déjà été publiée : repassez-la en brouillon pour la cacher, sans rien effacer." };
      if (formation.modules.some((m) => m.lecons.length) || formation._count.messagesFin)
        return { ok: false as const, erreur: "Des élèves ont déjà laissé une trace dans cette formation : elle ne peut plus être supprimée." };
      const lies = await automatisationsDuContenu({ genre: "formation", id: v.data.id }, tx);
      const toutes = [...lies.sources, ...lies.desactivees, ...lies.enPause];
      if (toutes.length) {
        const plusieurs = toutes.length > 1;
        const noms = toutes.map((a) => (a.nom ? guillemets(a.nom) : a.libelle)).join(", ");
        return {
          ok: false as const,
          erreur: `${plusieurs ? "Les automatisations" : "L’automatisation"} ${noms} ${plusieurs ? "désignent" : "désigne"} cette formation, l’un de ses modules ou l’une de ses leçons : ${plusieurs ? "changez-les" : "changez-la"} d’abord.`,
        };
      }
      await tx.formation.delete({ where: { id: v.data.id } });
      return OK;
    });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2003") return RELIEE_ENTRE_TEMPS;
    throw erreur;
  }
}
