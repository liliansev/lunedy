import "server-only";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { OrigineAcces } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { creemActif, reglerStatutProduit } from "@/lib/creem";
import { prisma } from "@/lib/db";
import { dateParis } from "@/lib/heure-paris";
import { CHAMPS_FORMULE, OFFRE_ARCHIVEE } from "@/lib/offres";
import { FINE, guillemets } from "@/lib/typographie";
import { CLE_TAG_LAB } from "@/lib/validations/acces";
import { type FormulaireInscriptionsInput, HEURE_FIN_PAR_DEFAUT, libellePrix, NOM_OFFRE_MAX, placesSaisies } from "@/lib/validations/offres";
import { type ApresAchatEntree, slugVitrine, type VitrineEntree } from "@/lib/validations/vitrines";
import { etatDesVentes, inscritsParOffre } from "@/lib/ventes";

// Offres de l'administration (/admin/offres) : lectures de la liste et de la page d'une offre, création, tags donnés,
// vitrine, inscriptions, suppression. Une offre donne un ou plusieurs tags, jamais le Lab (vendu par son abonnement
// Stripe d'origine). Ses inscrits sont comptés par la règle de lib/ventes.ts (élèves distincts avec un accès actif venu
// d'elle) ; les liens de paiement suivent par synchroniserLiens (lib/offres.ts), appelée par l'action.

// Dates du programme, au jour près en heure de Paris : le début à minuit, la fin à la dernière minute de son jour (le
// programme « du 3 au 14 novembre » dure encore le 14). partiesParis(fin).jour rend le jour saisi.
const DEBUT_DU_JOUR = "00:00";
const FIN_DU_JOUR = "23:59";

export class ErreurVitrine extends Error {
  constructor(
    message: string,
    // Champ du formulaire en cause, pour placer le message sous lui
    public champ: "slug" | "nom" | "tags" | null = null,
  ) {
    super(message);
  }
}

const OFFRE_INTROUVABLE = "Cette offre n’existe plus. Rechargez la page.";
const LAB_REFUSE = `Le Lab est vendu par son abonnement Stripe d’origine${FINE}: aucune offre ne le donne.`;

const codePrisma = (erreur: unknown) => (erreur instanceof Prisma.PrismaClientKnownRequestError ? erreur.code : null);
const PAR_POSITION = [{ position: "asc" }, { createdAt: "asc" }] satisfies Prisma.FormationOrderByWithRelationInput[];

// Deux offres ne portent pas le même nom, à la casse près : on les confondrait dans les listes et sur Stripe.
async function nomPris(nom: string, saufId?: string) {
  const autre = await prisma.offre.findFirst({
    where: { nom: { equals: nom, mode: "insensitive" }, ...(saufId ? { NOT: { id: saufId } } : {}) },
    select: { nom: true },
  });
  return autre ? new ErreurVitrine(`L’offre ${guillemets(autre.nom)} existe déjà. Choisissez un autre nom.`, "nom") : null;
}

// Groupes d'accès qu'une offre peut donner : ils existent tous, le Lab n'en est pas, et aucun n'est archivé, sauf parmi `dejaDonnes`
// (un tag archivé reste donné par l'offre qui le donnait, il ne s'ajoute plus).
async function verifierTags(ids: string[], dejaDonnes: string[] = []) {
  const tags = await prisma.tag.findMany({ where: { id: { in: ids } }, select: { id: true, cle: true, nom: true, archiveLe: true } });
  if (tags.length !== ids.length) throw new ErreurVitrine("Un groupe d’accès choisi n’existe plus. Rechargez la page.", "tags");
  if (tags.some((t) => t.cle === CLE_TAG_LAB)) throw new ErreurVitrine(LAB_REFUSE, "tags");
  const archive = tags.find((t) => t.archiveLe && !dejaDonnes.includes(t.id));
  if (archive) throw new ErreurVitrine(`Le groupe d’accès ${guillemets(archive.nom)} est archivé${FINE}: désarchivez-le pour le donner.`, "tags");
}

// Écrit sur une offre non archivée en une seule requête (UPDATE … WHERE archiveeLe IS NULL) : un archivage concurrent
// passe avant (rien n'est écrit, « offre archivée ») ou après (il dépublie et retire ce qui doit l'être), jamais entre
// une vérification et l'écriture. Lève « introuvable » ou « archivée » quand aucune ligne n'est écrite.
async function ecrireSiModifiable(offreId: string, data: Prisma.OffreUpdateManyMutationInput) {
  const { count } = await prisma.offre.updateMany({ where: { id: offreId, archiveeLe: null }, data });
  if (count) return;
  const offre = await prisma.offre.findUnique({ where: { id: offreId }, select: { id: true } });
  throw new ErreurVitrine(offre ? OFFRE_ARCHIVEE : OFFRE_INTROUVABLE);
}

// Adresse de la vitrine, à invalider après une écriture
async function adresseDe(offreId: string) {
  const offre = await prisma.offre.findUnique({ where: { id: offreId }, select: { slug: true } });
  if (!offre) throw new ErreurVitrine(OFFRE_INTROUVABLE);
  return { slug: offre.slug };
}

// Offre modifiable : elle existe et n'est pas archivée ; lève sinon (vérification avant les écritures qui lisent
// d'abord ; l'écriture elle-même repasse par ecrireSiModifiable).
async function offreModifiable(offreId: string) {
  const offre = await prisma.offre.findUnique({ where: { id: offreId }, select: { archiveeLe: true, tags: { select: { id: true } } } });
  if (!offre) throw new ErreurVitrine(OFFRE_INTROUVABLE);
  if (offre.archiveeLe) throw new ErreurVitrine(OFFRE_ARCHIVEE);
  return offre;
}

// Adresse libre tirée du nom (« bootcamp-make », sinon « bootcamp-make-2 »…), « offre » si le nom ne donne rien.
async function slugLibre(nom: string) {
  const base = slugVitrine(nom).slice(0, 55).replace(/-+$/g, "") || "offre";
  const prises = new Set((await prisma.offre.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((o) => o.slug));
  if (!prises.has(base)) return base;
  for (let n = 2; ; n += 1) if (!prises.has(`${base}-${n}`)) return `${base}-${n}`;
}

// ——— Lectures

const TAG_COURT = { id: true, cle: true, nom: true, couleur: true } satisfies Prisma.TagSelect;

// Liste des offres, dans l'ordre de leur création : tags donnés, vitrine, formules et état des inscriptions.
export async function listeOffresAdmin(maintenant = new Date()) {
  const [offres, inscrits] = await Promise.all([
    prisma.offre.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        nom: true,
        slug: true,
        publiee: true,
        archiveeLe: true,
        debut: true,
        fin: true,
        venteFin: true,
        placesMax: true,
        tags: { orderBy: { createdAt: "asc" }, select: TAG_COURT },
        formules: { select: { enVente: true, lienActif: true } },
      },
    }),
    inscritsParOffre(maintenant),
  ]);
  return offres.map(({ formules, ...o }) => ({
    ...o,
    formulesEnVente: formules.filter((f) => f.enVente).length,
    formulesRetirees: formules.filter((f) => !f.enVente).length,
    // Formules en vente dont le lien est éteint chez Stripe : le verdict de la liste le dit comme la page de l'offre
    formulesEteintes: formules.filter((f) => f.enVente && f.lienActif === false).length,
    ventes: etatDesVentes(o, inscrits.get(o.id) ?? 0, maintenant),
  }));
}

export type OffreListee = Awaited<ReturnType<typeof listeOffresAdmin>>[number];

// Nom d'une offre pour le titre de l'onglet ; null pour une offre inconnue.
export async function nomOffre(offreId: string) {
  return (await prisma.offre.findUnique({ where: { id: offreId }, select: { nom: true } }))?.nom ?? null;
}

// Tags qu'une offre peut donner (hors Lab et hors tags archivés, sauf ceux de `inclure`, déjà donnés), dans l'ordre
// d'attribution des couleurs, avec ce qu'ils ouvrent.
export function tagsDonnables(inclure: string[] = []) {
  return prisma.tag.findMany({
    where: { cle: { not: CLE_TAG_LAB }, OR: [{ archiveLe: null }, { id: { in: inclure } }] },
    orderBy: { createdAt: "asc" },
    // `lives` : le groupe donne l'accès aux lives (Tag.lives), dit dans l'étape Accès d'une offre
    select: { ...TAG_COURT, lives: true, formations: { orderBy: PAR_POSITION, select: { titre: true } } },
  });
}

export type Participant = {
  id: string;
  nom: string;
  email: string;
  // Le plus ancien de ses accès actifs venus de l'offre
  inscritLe: Date;
  origines: OrigineAcces[];
  // Tags de l'offre qu'il a encore (accès actifs venus d'elle), sur le nombre qu'elle donne
  tags: number;
};

// Page d'une offre ; null pour une offre inconnue (la page répond « introuvable »).
export async function offreAdmin(offreId: string, maintenant = new Date()) {
  const offre = await prisma.offre.findUnique({
    where: { id: offreId },
    select: {
      id: true,
      nom: true,
      slug: true,
      accroche: true,
      presentation: true,
      debut: true,
      fin: true,
      publiee: true,
      venteFin: true,
      placesMax: true,
      stripeProduitId: true,
      archiveeLe: true,
      creemTest: true,
      merciMessage: true,
      merciBoutonLibelle: true,
      merciBoutonUrl: true,
      // État du lien chez Stripe tel que mémorisé (écart montré sur la page, « Réaligner »)
      formules: { orderBy: { createdAt: "asc" }, select: { ...CHAMPS_FORMULE, lienActif: true } },
      // Durée de l'accès à chaque groupe (aucune ligne : sans fin)
      durees: { select: { tagId: true, jours: true } },
      tags: {
        orderBy: { createdAt: "asc" },
        select: {
          ...TAG_COURT,
          archiveLe: true,
          lives: true,
          suiviPresence: true,
          themesLives: true,
          sujetProjet: true,
          formations: { orderBy: PAR_POSITION, select: { id: true, titre: true, statut: true } },
          _count: { select: { evenements: true } },
        },
      },
    },
  });
  if (!offre) return null;

  const tagIds = offre.tags.map((t) => t.id);
  const actifs = accesActif(maintenant);
  const [acces, formations, evenements, depotsEnAttente] = await Promise.all([
    prisma.acces.findMany({
      // Sans les comptes d'aperçu : le miroir d'un élève porte la copie de ses accès, offre comprise.
      where: { offreId, ...actifs, user: SANS_APERCU },
      orderBy: { debut: "asc" },
      select: { debut: true, origine: true, tagId: true, user: { select: { id: true, name: true, email: true } } },
    }),
    // Contenu : l'union de ce que les tags ouvrent (une formation ouverte par deux tags n'apparaît qu'une fois)
    prisma.formation.findMany({
      where: { tags: { some: { id: { in: tagIds } } } },
      orderBy: PAR_POSITION,
      select: { id: true, titre: true, statut: true, modules: { select: { lecons: { select: { type: true, statut: true } } } } },
    }),
    prisma.evenement.findMany({
      where: { tags: { some: { id: { in: tagIds } } } },
      orderBy: { debut: "asc" },
      select: { id: true, titre: true, debut: true, fin: true },
    }),
    // Exercices rendus par les participants dans les formations de l'offre, pas encore corrigés (/admin/ateliers)
    prisma.depotAtelier.count({
      where: {
        statut: "DEPOSE",
        user: { ...SANS_APERCU, acces: { some: { offreId, ...actifs } } },
        lecon: { module: { formation: { tags: { some: { id: { in: tagIds } } } } } },
      },
    }),
  ]);

  // Un élève par ligne, quel que soit le nombre de tags que l'offre lui a donnés.
  const parEleve = new Map<string, Participant & { tagIds: Set<string> }>();
  for (const a of acces) {
    const deja = parEleve.get(a.user.id);
    if (deja) {
      deja.tagIds.add(a.tagId);
      if (!deja.origines.includes(a.origine)) deja.origines.push(a.origine);
      continue;
    }
    parEleve.set(a.user.id, {
      id: a.user.id,
      nom: a.user.name,
      email: a.user.email,
      inscritLe: a.debut,
      origines: [a.origine],
      tags: 0,
      tagIds: new Set([a.tagId]),
    });
  }
  const participants: Participant[] = [...parEleve.values()].map(({ tagIds: ids, ...p }) => ({ ...p, tags: ids.size }));

  const { formules, tags, durees, ...reste } = offre;
  const jours = new Map(durees.map((d) => [d.tagId, d.jours]));
  return {
    ...reste,
    formules,
    // Une offre qui a eu une formule ne se supprime plus (ses liens ont pu être payés) : elle se retire de la vente. Une
    // offre de test, si (aucun argent n'a pu passer) : ses formules partent avec elle (supprimerOffre).
    supprimable: formules.length === 0 || reste.creemTest,
    // `lives` : lives dont le groupe est le public ; `accesLives` : le groupe donne l'accès aux lives (Tag.lives) ;
    // `jours` : durée de l'accès que l'offre donne à ce groupe, null sans fin
    tags: tags.map(({ _count, lives, ...t }) => ({ ...t, accesLives: lives, lives: _count.evenements, jours: jours.get(t.id) ?? null })),
    ventes: etatDesVentes(offre, participants.length, maintenant),
    formations: formations.map(({ modules, ...f }) => {
      const lecons = modules.flatMap((m) => m.lecons);
      return {
        ...f,
        lecons: lecons.length,
        publiees: lecons.filter((l) => l.statut === "PUBLIEE").length,
        // Exercices à rendre : les ateliers publiés
        exercices: lecons.filter((l) => l.type === "ATELIER" && l.statut === "PUBLIEE").length,
      };
    }),
    // À venir : pas encore finis (un live en cours en fait partie) ; passés : le plus récent d'abord
    lives: {
      aVenir: evenements.filter((e) => e.fin >= maintenant),
      passes: evenements.filter((e) => e.fin < maintenant).reverse(),
    },
    depotsEnAttente,
    participants,
    maintenant,
  };
}

export type OffreDetail = NonNullable<Awaited<ReturnType<typeof offreAdmin>>>;

// ——— Écritures

// Nouvelle offre : son nom et, facultativement, les tags qu'elle donne (aucun : l'étape Accès de sa page reste à faire).
// Elle naît en brouillon, sans formule, l'adresse de sa vitrine tirée du nom (modifiable ensuite). Rend son identifiant.
export async function creerOffre({ nom, tags }: { nom: string; tags: string[] }) {
  const pris = await nomPris(nom);
  if (pris) throw pris;
  await verifierTags(tags);
  // Deux créations simultanées butent sur l'unicité : même nom (refus), ou même adresse tirée de noms proches (nouvel essai).
  for (let essai = 0; ; essai += 1) {
    try {
      const offre = await prisma.offre.create({
        data: { nom, slug: await slugLibre(nom), tags: { connect: tags.map((id) => ({ id })) } },
        select: { id: true },
      });
      return offre.id;
    } catch (erreur) {
      if (codePrisma(erreur) === "P2002") {
        const prisEntreTemps = await nomPris(nom);
        if (prisEntreTemps) throw prisEntreTemps;
        if (essai < 2) continue;
      }
      if (codePrisma(erreur) === "P2025") throw new ErreurVitrine("Un groupe d’accès choisi n’existe plus. Rechargez la page.", "tags");
      throw erreur;
    }
  }
}

// « Dupliquer l'offre » : une nouvelle offre en brouillon (vitrine non publiée), sous le nom `nom` (unique), avec les
// réglages de l'offre d'origine : groupes d'accès donnés (sauf ceux archivés depuis, qui ne s'ajoutent plus à une offre),
// places, fin des inscriptions si elle est encore à venir, vitrine (accroche, présentation, dates du programme si elles ne
// sont pas toutes passées) et après l'achat. Les formules ne sont PAS recréées : chacune créerait un prix et un lien de
// paiement Stripe qui encaissent aussitôt ; elles s'ajoutent à l'étape Formules de la copie (`formules` : les libellés
// de celles qui étaient en vente, pour le dire). Ni produit Stripe, ni participant, ni archivage. Rend l'identifiant de
// la copie et ce qui n'a pas été repris.
export async function dupliquerOffre(offreId: string, nom: string, maintenant = new Date()) {
  const source = await prisma.offre.findUnique({
    where: { id: offreId },
    select: {
      accroche: true,
      presentation: true,
      debut: true,
      fin: true,
      venteFin: true,
      placesMax: true,
      merciMessage: true,
      merciBoutonLibelle: true,
      merciBoutonUrl: true,
      tags: { orderBy: { createdAt: "asc" }, select: { id: true, nom: true, cle: true, archiveLe: true } },
      durees: { select: { tagId: true, jours: true } },
      formules: { where: { enVente: true }, orderBy: { createdAt: "asc" }, select: { mode: true, prixCentimes: true, nbEcheances: true, essaiJours: true } },
    },
  });
  if (!source) throw new ErreurVitrine(OFFRE_INTROUVABLE);
  const pris = await nomPris(nom);
  if (pris) throw pris;
  const tags = source.tags.filter((t) => !t.archiveLe && t.cle !== CLE_TAG_LAB);
  const programmePasse = (source.fin ?? source.debut) !== null && (source.fin ?? source.debut)! < maintenant;
  const venteFinPassee = source.venteFin !== null && source.venteFin <= maintenant;
  for (let essai = 0; ; essai += 1) {
    try {
      const copie = await prisma.offre.create({
        data: {
          nom,
          slug: await slugLibre(nom),
          accroche: source.accroche,
          presentation: source.presentation,
          debut: programmePasse ? null : source.debut,
          fin: programmePasse ? null : source.fin,
          venteFin: venteFinPassee ? null : source.venteFin,
          placesMax: source.placesMax,
          merciMessage: source.merciMessage,
          merciBoutonLibelle: source.merciBoutonLibelle,
          merciBoutonUrl: source.merciBoutonUrl,
          tags: { connect: tags.map((t) => ({ id: t.id })) },
          // Les durées des groupes repris suivent
          durees: { create: source.durees.filter((d) => tags.some((t) => t.id === d.tagId)).map((d) => ({ tagId: d.tagId, jours: d.jours })) },
        },
        select: { id: true },
      });
      return {
        id: copie.id,
        formules: source.formules.map((f) => libellePrix(f.prixCentimes, f.mode, f.nbEcheances, f.essaiJours)),
        groupesArchives: source.tags.filter((t) => t.archiveLe).map((t) => t.nom),
        datesNonReprises: programmePasse || venteFinPassee,
      };
    } catch (erreur) {
      if (codePrisma(erreur) === "P2002") {
        const prisEntreTemps = await nomPris(nom);
        if (prisEntreTemps) throw prisEntreTemps;
        if (essai < 2) continue;
      }
      if (codePrisma(erreur) === "P2025") throw new ErreurVitrine("Un groupe d’accès de l’offre n’existe plus. Rechargez la page.");
      throw erreur;
    }
  }
}

// Nom libre pour la copie d'une offre : « Bootcamp (copie) », puis « Bootcamp (copie 2) »… dans la limite du nom.
export async function nomDeCopie(offreId: string) {
  const offre = await prisma.offre.findUnique({ where: { id: offreId }, select: { nom: true } });
  if (!offre) return null;
  for (let n = 1; n < 50; n += 1) {
    const suffixe = n === 1 ? " (copie)" : ` (copie ${n})`;
    const nom = `${offre.nom.slice(0, NOM_OFFRE_MAX - suffixe.length).trimEnd()}${suffixe}`;
    if (!(await nomPris(nom))) return nom;
  }
  return null;
}

// Tags donnés par l'offre, remplacés par `tags` (un au moins, jamais le Lab, pas un tag archivé de plus). Les
// participants déjà inscrits gardent leurs accès tels quels : un tag ajouté ne vaut que pour les inscriptions suivantes.
// `durees` : durée en jours de l'accès à chaque groupe (DureeOffre), par identifiant ; absent : sans fin. Elles aussi
// ne valent que pour les inscriptions suivantes. Refus : tous les groupes datés alors qu'une formule en plusieurs fois
// est en vente (son abonnement n'aurait aucun accès à suivre, lib/acces.ts).
export async function ecrireTagsOffre(offreId: string, tags: string[], durees: Record<string, number> = {}) {
  const offre = await offreModifiable(offreId);
  await verifierTags(
    tags,
    offre.tags.map((t) => t.id),
  );
  const datees = tags.flatMap((tagId) => (durees[tagId] ? [{ offreId, tagId, jours: durees[tagId] }] : []));
  if (datees.length === tags.length && (await prisma.formule.count({ where: { offreId, enVente: true, mode: "ECHEANCES" } }))) {
    throw new ErreurVitrine(`Cette offre se vend en plusieurs fois${FINE}: gardez un groupe sans limite de durée, ou retirez d’abord cette formule.`, "tags");
  }
  try {
    await prisma.$transaction(async (tx) => {
      // La première écriture verrouille la ligne : un archivage concurrent attend la fin de la transaction, ou l'a
      // déjà emporté (aucune ligne écrite).
      const { count } = await tx.offre.updateMany({ where: { id: offreId, archiveeLe: null }, data: { updatedAt: new Date() } });
      if (!count) {
        const existe = await tx.offre.findUnique({ where: { id: offreId }, select: { id: true } });
        throw new ErreurVitrine(existe ? OFFRE_ARCHIVEE : OFFRE_INTROUVABLE);
      }
      await tx.offre.update({ where: { id: offreId }, data: { tags: { set: tags.map((id) => ({ id })) } } });
      await tx.dureeOffre.deleteMany({ where: { offreId } });
      if (datees.length) await tx.dureeOffre.createMany({ data: datees });
    });
  } catch (erreur) {
    if (codePrisma(erreur) === "P2025") throw new ErreurVitrine("Un groupe d’accès choisi n’existe plus. Rechargez la page.", "tags");
    throw erreur;
  }
}

// Vitrine de l'offre : nom, adresse, accroche, présentation, dates du programme. La publication se règle à part
// (ecrirePublication, étape Publication de la page de l'offre). Nom et adresse sont uniques : pris par une autre offre,
// le message dit laquelle. Rend l'adresse enregistrée et l'ancienne si elle a changé (à invalider aussi), et si le nom a
// changé (le produit Stripe suit, lib/offres.ts).
export async function ecrireVitrine(offreId: string, v: VitrineEntree): Promise<{ slug: string; ancienSlug: string | null; renommee: boolean }> {
  await offreModifiable(offreId);
  const [avant, prise, pris] = await Promise.all([
    prisma.offre.findUnique({ where: { id: offreId }, select: { slug: true, nom: true } }),
    prisma.offre.findUnique({ where: { slug: v.slug }, select: { id: true, nom: true } }),
    nomPris(v.nom, offreId),
  ]);
  if (!avant) throw new ErreurVitrine(OFFRE_INTROUVABLE);
  if (pris) throw pris;
  const adressePrise = (nom?: string) =>
    new ErreurVitrine(`L’adresse /offres/${v.slug} est déjà prise${nom ? ` par l’offre ${guillemets(nom)}` : ""}. Choisissez-en une autre.`, "slug");
  if (prise && prise.id !== offreId) throw adressePrise(prise.nom);

  try {
    await ecrireSiModifiable(offreId, {
      nom: v.nom,
      slug: v.slug,
      accroche: v.accroche || null,
      presentation: v.presentation || null,
      debut: v.debut ? dateParis(v.debut, DEBUT_DU_JOUR) : null,
      fin: v.fin ? dateParis(v.fin, FIN_DU_JOUR) : null,
    });
  } catch (erreur) {
    // P2002 : le même nom ou la même adresse enregistrés entre la vérification et l'écriture.
    if (codePrisma(erreur) === "P2002") throw (await nomPris(v.nom, offreId)) ?? adressePrise();
    throw erreur;
  }
  return { slug: v.slug, ancienSlug: avant.slug !== v.slug ? avant.slug : null, renommee: avant.nom !== v.nom };
}

// Vitrine publiée dans le catalogue des élèves, ou remise en brouillon (étape Publication). Rend son adresse (à
// invalider).
export async function ecrirePublication(offreId: string, publiee: boolean): Promise<{ slug: string }> {
  // Une offre de test ne se montre jamais aux élèves (catalogue, « À découvrir ») : ses achats se font par /acheter.
  if (publiee && (await prisma.offre.findUnique({ where: { id: offreId }, select: { creemTest: true } }))?.creemTest) {
    throw new ErreurVitrine(`C’est une offre de test${FINE}: sa vitrine ne se publie pas. Les achats d’essai passent par le lien de chaque formule.`);
  }
  // Une offre archivée n'est jamais publiée, même si l'archivage arrive pendant la publication.
  await ecrireSiModifiable(offreId, { publiee });
  return adresseDe(offreId);
}

// Offre de test (Offre.creemTest) : ses formules se vendront par le mode test de Creem. Réglable tant que l'offre n'a
// aucune formule (une formule vit dans le mode où elle est née) ; marquée de test, sa vitrine est remise en brouillon.
export async function ecrireOffreDeTest(offreId: string, test: boolean): Promise<{ slug: string }> {
  await offreModifiable(offreId);
  const { count } = await prisma.offre.updateMany({
    where: { id: offreId, archiveeLe: null, formules: { none: {} } },
    data: { creemTest: test, ...(test ? { publiee: false } : {}) },
  });
  if (!count) throw new ErreurVitrine(`Cette offre a déjà une formule${FINE}: le mode test ne se règle qu’avant la première.`);
  return adresseDe(offreId);
}

// Fin des inscriptions et nombre de places de l'offre (jour et heure de Paris, sans heure 23 h 59 ; places en texte, vide
// pour sans limite). Une date passée est permise : elle ferme les inscriptions. Rend l'adresse de la vitrine (à
// invalider). Les liens de paiement suivent par synchroniserLiens.
export async function ecrireInscriptions(offreId: string, v: FormulaireInscriptionsInput): Promise<{ slug: string }> {
  const jour = v.jour.trim();
  await ecrireSiModifiable(offreId, {
    venteFin: jour ? dateParis(jour, v.heure.trim() || HEURE_FIN_PAR_DEFAUT) : null,
    placesMax: v.places.trim() ? placesSaisies(v.places) : null,
  });
  return adresseDe(offreId);
}

// Après l'achat : message de remerciement et bouton, vides pour rien de plus que la page et l'e-mail habituels. Rend
// l'adresse de la vitrine (à invalider).
export async function ecrireApresAchat(offreId: string, v: ApresAchatEntree): Promise<{ slug: string }> {
  await ecrireSiModifiable(offreId, { merciMessage: v.message || null, merciBoutonLibelle: v.libelle || null, merciBoutonUrl: v.url || null });
  return adresseDe(offreId);
}

// Supprime une offre qui n'a jamais eu de formule (sinon ses liens ont pu être payés : elle se retire de la vente), ou
// une offre de test : ses formules ne se vendent que par le mode test de Creem, aucun argent n'a pu passer, elles
// partent avec elle. Les accès qu'elle a donnés (à la main, ou par un achat de test) restent, sans offre. La condition
// est revérifiée au moment de supprimer, et la clé étrangère des formules refuse de toute façon la suppression d'une
// offre réelle qui en a (P2003). Rend son nom et son adresse.
export async function supprimerOffre(offreId: string) {
  const offre = await prisma.offre.findUnique({
    where: { id: offreId },
    select: { nom: true, slug: true, creemTest: true, formules: { select: { id: true, fournisseur: true } } },
  });
  if (!offre) throw new ErreurVitrine(OFFRE_INTROUVABLE);
  const DEJA_VENDUE = new ErreurVitrine(`Cette offre a des formules de paiement${FINE}: elle ne se supprime pas. Retirez ses formules de la vente.`);
  if (offre.formules.length && !offre.creemTest) throw DEJA_VENDUE;
  // Offre de test : ses produits Creem s'archivent d'abord, sans rien bloquer (un paiement de test arrivé après ne
  // retrouve plus sa formule et le webhook l'ignore, `produit_hors_lms`). Le mode d'une offre ne change plus une fois
  // qu'elle a une formule (ecrireOffreDeTest) : une offre réelle ne passe jamais par ici avec des formules.
  if (offre.creemTest) await archiverProduitsTest(offre.formules);
  try {
    const { count } = await prisma.$transaction(async (tx) => {
      if (offre.creemTest) await tx.formule.deleteMany({ where: { offreId, offre: { creemTest: true } } });
      return tx.offre.deleteMany({ where: { id: offreId, OR: [{ creemTest: true }, { formules: { none: {} } }] } });
    });
    if (!count) throw (await prisma.offre.findUnique({ where: { id: offreId }, select: { id: true } })) ? DEJA_VENDUE : new ErreurVitrine(OFFRE_INTROUVABLE);
  } catch (erreur) {
    if (codePrisma(erreur) === "P2003") throw DEJA_VENDUE;
    throw erreur;
  }
  return { nom: offre.nom, slug: offre.slug };
}

// Produits Creem des formules d'une offre de test, archivés dans le mode test de Creem avant de supprimer l'offre. Un refus
// (clé de test retirée, produit déjà parti) est noté au journal et n'empêche pas la suppression : rien ne s'y encaisse.
async function archiverProduitsTest(formules: { id: string; fournisseur: string }[]) {
  if (!creemActif(true)) return;
  for (const f of formules) {
    if (f.fournisseur !== "CREEM") continue;
    try {
      await reglerStatutProduit(f.id, false, true);
    } catch (erreur) {
      console.error(`[offres] produit Creem de test non archivé à la suppression (formule ${f.id})`, erreur);
    }
  }
}

// Après une écriture : les pages d'administration de l'offre, la vitrine (ancienne adresse comprise), l'accueil de
// l'élève (catalogue) et la page des groupes d'accès (« Donné par »). À appeler depuis une action serveur.
export function invaliderOffre(offreId: string, adresses: (string | null)[] = []) {
  for (const chemin of ["/admin/offres", `/admin/offres/${offreId}`, "/admin/groupes", "/"]) revalidatePath(chemin);
  for (const slug of new Set(adresses.filter((a): a is string => Boolean(a)))) revalidatePath(`/offres/${slug}`);
}
