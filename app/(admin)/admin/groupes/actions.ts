"use server";

import { Prisma } from "@/generated/prisma/client";
import { COMPTES_APERCU, SANS_APERCU } from "@/lib/apercu";
import { desactiverWorkflows, workflowsLies } from "@/lib/automatisations-admin";
import { prisma } from "@/lib/db";
import { CLE_TAG_LAB } from "@/lib/lab";
import { utilisateurCourant } from "@/lib/session";
import { FINE, guillemets } from "@/lib/typographie";
import { slugifier } from "@/lib/validations/formation";
import { archiverTagSchema, modifierTagSchema, supprimerTagSchema, tagSchema, type ModifierTagInput, type TagInput } from "@/lib/validations/tags";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const INTROUVABLE = { ok: false as const, erreur: "Ce groupe d’accès n’existe plus. Rechargez la page." };

async function estAdmin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN";
}

function premiereErreur(erreur: { issues: { message: string }[] }) {
  return { ok: false as const, erreur: erreur.issues[0]?.message ?? "Valeur invalide." };
}

// Deux groupes d'accès ne portent pas le même nom, à la casse près : on les confondrait dans les listes.
async function nomPris(nom: string, saufId?: string) {
  const autre = await prisma.tag.findFirst({
    where: { nom: { equals: nom, mode: "insensitive" }, ...(saufId ? { NOT: { id: saufId } } : {}) },
    select: { nom: true },
  });
  return autre ? { ok: false as const, erreur: `Le groupe d’accès ${guillemets(autre.nom)} existe déjà.` } : null;
}

async function formationsInconnues(ids: string[]) {
  const uniques = [...new Set(ids)];
  const connues = await prisma.formation.count({ where: { id: { in: uniques } } });
  return connues !== uniques.length ? { ok: false as const, erreur: "Une formation choisie n’existe plus. Rechargez la page." } : null;
}

// La clé sert à l'automatisation de vente (`tag` de l'API d'accès) : tirée du nom à la création, elle ne change plus ensuite.
async function cleLibre(nom: string) {
  const base = slugifier(nom).slice(0, 50).replace(/-+$/g, "") || "tag";
  const prises = new Set((await prisma.tag.findMany({ where: { cle: { startsWith: base } }, select: { cle: true } })).map((t) => t.cle));
  if (!prises.has(base)) return base;
  for (let n = 2; ; n += 1) if (!prises.has(`${base}-${n}`)) return `${base}-${n}`;
}

const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);

// Formations publiées dont ce tag est le seul : sans lui, plus aucun élève ne les verrait (la même règle refuse
// de publier une formation sans tag).
async function seulTagDeFormationsPubliees(tagId: string, ids?: string[]) {
  if (ids && !ids.length) return null;
  const seules = await prisma.formation.findMany({
    where: { ...(ids ? { id: { in: ids } } : {}), statut: "PUBLIEE", tags: { some: { id: tagId }, every: { id: tagId } } },
    select: { titre: true },
  });
  if (!seules.length) return null;
  const titres = seules.map((f) => guillemets(f.titre)).join(", ");
  return {
    ok: false as const,
    erreur:
      seules.length > 1
        ? `${titres} sont publiées et n’ont que ce groupe d’accès${FINE}: sans lui, plus aucun élève ne les verrait. Donnez-leur d’abord un autre groupe, ou repassez-les en brouillon.`
        : `${titres} est publiée et n’a que ce groupe d’accès${FINE}: sans lui, plus aucun élève ne la verrait. Donnez-lui d’abord un autre groupe, ou repassez-la en brouillon.`,
  };
}

export async function creerTag(entree: TagInput): Promise<Resultat<{ cle: string }>> {
  const v = tagSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { nom, couleur, formations } = v.data;
  const refus = (await nomPris(nom)) ?? (await formationsInconnues(formations));
  if (refus) return refus;

  // Deux créations simultanées butent sur l'unicité : même nom (refus), ou même clé tirée de noms proches (nouvel essai).
  for (let essai = 0; ; essai += 1) {
    try {
      const tag = await prisma.tag.create({
        data: { nom, couleur, cle: await cleLibre(nom), formations: { connect: [...new Set(formations)].map((id) => ({ id })) } },
        select: { cle: true },
      });
      return { ok: true, donnees: tag };
    } catch (erreur) {
      const code = codePrisma(erreur);
      if (code === "P2002") {
        const pris = await nomPris(nom);
        if (pris) return pris;
        if (essai < 2) continue;
      }
      if (code === "P2025") return { ok: false, erreur: "Une formation choisie n’existe plus. Rechargez la page." };
      throw erreur;
    }
  }
}

export async function modifierTag(entree: ModifierTagInput): Promise<Resultat> {
  const v = modifierTagSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const { id, nom, couleur } = v.data;
  const ajouts = [...new Set(v.data.ajouts)];
  if (!(await prisma.tag.findUnique({ where: { id }, select: { id: true } }))) return INTROUVABLE;
  // Une formation supprimée entre-temps n'a plus rien à détacher.
  const retraits = (await prisma.formation.findMany({ where: { id: { in: v.data.retraits } }, select: { id: true } })).map((f) => f.id);
  const refus = (await nomPris(nom, id)) ?? (await formationsInconnues(ajouts)) ?? (await seulTagDeFormationsPubliees(id, retraits));
  if (refus) return refus;

  try {
    await prisma.tag.update({
      where: { id },
      data: { nom, couleur, formations: { connect: ajouts.map((f) => ({ id: f })), disconnect: retraits.map((f) => ({ id: f })) } },
    });
    return { ok: true, donnees: null };
  } catch (erreur) {
    const code = codePrisma(erreur);
    if (code === "P2002") return { ok: false, erreur: `Le groupe d’accès ${guillemets(nom)} existe déjà.` };
    if (code === "P2025") {
      console.error("[groupes] modification sur un groupe d'accès ou une formation disparus", id, erreur);
      return { ok: false, erreur: "Ce groupe d’accès ou une formation choisie n’existe plus. Rechargez la page." };
    }
    throw erreur;
  }
}

// Un tag donné par une offre reste : l'offre le donne à chaque achat (la vente vit sur l'offre, lib/offres.ts) ;
// un tag déjà donné reste, pour l'historique des accès (un accès ne se supprime jamais) ;
// un tag qui sert de public à un événement aussi : sans lui, l'événement s'ouvrirait à tous les élèves ;
// de même pour un tag qui limite des liens de la barre latérale : sans lui, le lien réservé deviendrait visible de tous.
// Automatisations liées à ce groupe, lues à l'ouverture de la confirmation de suppression.
export async function usageGroupe(entree: { id: string }): Promise<Resultat<Awaited<ReturnType<typeof workflowsLies>>>> {
  const v = supprimerTagSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return { ok: true, donnees: await workflowsLies({ genre: "groupe", id: v.data.id }) };
}

// Ses workflows : ceux qui partent de lui (groupe donné, fin d'accès, délai) sont supprimés avec lui (clé étrangère), ceux
// qu'il laisse incomplets sont désactivés (gardés pour être revus), les autres le perdent de leur audience ou d'une étape.
export async function supprimerTag(entree: { id: string }): Promise<Resultat<{ nom: string; automatisationsSupprimees: number; automatisationsDesactivees: number }>> {
  const v = supprimerTagSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;

  const tag = await prisma.tag.findUnique({
    where: { id: v.data.id },
    // Les accès des comptes d'aperçu des admins (lib/apercu.ts) ne comptent pas : ils sont effacés avec le tag.
    select: {
      nom: true,
      cle: true,
      offres: { select: { nom: true }, take: 3 },
      _count: { select: { acces: { where: { user: SANS_APERCU } }, evenements: true, liens: true } },
    },
  });
  if (!tag) return INTROUVABLE;
  if (tag.cle === CLE_TAG_LAB) return { ok: false, erreur: `Le groupe du Lab sert au webhook Stripe des abonnements${FINE}: il ne se supprime pas.` };
  if (tag.offres.length)
    return {
      ok: false,
      erreur: `Ce groupe d’accès est donné par ${tag.offres.length > 1 ? "des offres" : "l’offre"} ${tag.offres.map((o) => guillemets(o.nom)).join(", ")}${FINE}: retirez-le d’abord de leurs groupes donnés.`,
    };
  if (tag._count.acces) return { ok: false, erreur: `Ce groupe d’accès a déjà été donné à des élèves${FINE}: il reste pour garder l’historique de leurs accès.` };
  if (tag._count.evenements) return { ok: false, erreur: `Ce groupe d’accès sert de public à des lives${FINE}: retirez-le d’abord de ces lives.` };
  if (tag._count.liens) return { ok: false, erreur: `Ce groupe d’accès limite des liens de la barre latérale${FINE}: retirez-le d’abord de ces liens.` };
  const orphelines = await seulTagDeFormationsPubliees(v.data.id);
  if (orphelines) return orphelines;

  const DEVENU_UTILE = { ok: false as const, erreur: `Ce groupe d’accès vient d’être donné, ajouté à un live, à un lien ou à une offre${FINE}: il ne peut plus être supprimé.` };
  try {
    // Un accès, un événement ou un lien ajouté entre-temps : la condition est revérifiée au moment de supprimer,
    // et la clé étrangère des accès refuse de toute façon la suppression (P2003). Les accès des comptes d'aperçu
    // partent d'abord, dans la même transaction (un refus les laisse en place).
    const auto = await workflowsLies({ genre: "groupe", id: v.data.id });
    const count = await prisma.$transaction(async (tx) => {
      await tx.acces.deleteMany({ where: { tagId: v.data.id, user: COMPTES_APERCU } });
      await desactiverWorkflows(
        tx,
        auto.desactivees.map((a) => a.id),
      );
      const supprimes = await tx.tag.deleteMany({
        where: { id: v.data.id, offres: { none: {} }, acces: { none: {} }, evenements: { none: {} }, liens: { none: {} } },
      });
      if (!supprimes.count) throw new TagDevenuUtile();
      return supprimes.count;
    }).catch((erreur: unknown) => {
      if (erreur instanceof TagDevenuUtile) return 0;
      throw erreur;
    });
    if (!count) return (await prisma.tag.findUnique({ where: { id: v.data.id }, select: { id: true } })) ? DEVENU_UTILE : INTROUVABLE;
    return { ok: true, donnees: { nom: tag.nom, automatisationsSupprimees: auto.supprimees.length, automatisationsDesactivees: auto.desactivees.length } };
  } catch (erreur) {
    if (codePrisma(erreur) === "P2003") return DEVENU_UTILE;
    throw erreur;
  }
}

// Suppression refusée au dernier moment (tag donné ou utilisé entre-temps) : annule la transaction, accès d'aperçu compris.
class TagDevenuUtile extends Error {}

// Archiver un groupe d'accès : il sort des sélecteurs de l'admin (nouvelle offre, groupes d'une offre, « Donner un accès », public d'un
// live, filtre des élèves), sans toucher aux accès en cours ni aux offres qui le donnent déjà. Le Lab reste actif : son
// abonnement Stripe d'origine passe par lui. Rend les offres non archivées qui le donnent (avertissement).
export async function archiverTag(entree: { id: string; archive: boolean }): Promise<Resultat<{ nom: string; offres: string[] }>> {
  const v = archiverTagSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const tag = await prisma.tag.findUnique({
    where: { id: v.data.id },
    select: { nom: true, cle: true, offres: { where: { archiveeLe: null }, select: { nom: true } } },
  });
  if (!tag) return INTROUVABLE;
  if (v.data.archive && tag.cle === CLE_TAG_LAB) return { ok: false, erreur: `Le Lab ne s’archive pas${FINE}: son abonnement Stripe d’origine passe par lui.` };
  await prisma.tag.update({ where: { id: v.data.id }, data: { archiveLe: v.data.archive ? new Date() : null } });
  return { ok: true, donnees: { nom: tag.nom, offres: v.data.archive ? tag.offres.map((o) => o.nom) : [] } };
}
