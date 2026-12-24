import "server-only";
import { z } from "zod";
import type { TypeVeille } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { TYPES_VEILLE, veilleSchema } from "@/lib/validations/qualiopi";

// Journal de veille (indicateurs 23, 24 et 25, page /admin/veille) : ce que l'organisme a lu ou suivi, ce qu'il en retient
// et ce que ça change pour ses formations. Une entrée peut faire naître une action d'amélioration (origine « veille »,
// registre de l'indicateur 32) ; supprimer l'entrée laisse l'action au registre. Le tableau Qualiopi dit un indicateur
// de veille couvert quand une entrée de son type a moins de 12 mois et qu'au moins une dit ce qu'elle change.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

export const DOUZE_MOIS = 365 * 86_400_000;

// Filtre de la page, dans l'adresse (?type=reglementaire)
export const FILTRES_VEILLE = { reglementaire: "REGLEMENTAIRE", metiers: "METIERS", pedagogique: "PEDAGOGIQUE" } as const satisfies Record<string, TypeVeille>;
export type FiltreVeille = keyof typeof FILTRES_VEILLE;

export function lireFiltreVeille(valeur: string | undefined): FiltreVeille | null {
  // Object.hasOwn : « constructor » ou « __proto__ » ne passent pas pour un filtre
  return valeur && Object.hasOwn(FILTRES_VEILLE, valeur) ? (valeur as FiltreVeille) : null;
}

export async function journalVeille(filtre: FiltreVeille | null) {
  const [entrees, parType] = await Promise.all([
    prisma.entreeVeille.findMany({
      where: filtre ? { type: FILTRES_VEILLE[filtre] } : undefined,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 500,
      select: {
        id: true,
        type: true,
        date: true,
        source: true,
        lien: true,
        retenu: true,
        suite: true,
        amelioration: { select: { id: true, statut: true } },
      },
    }),
    prisma.entreeVeille.groupBy({ by: ["type"], _count: true, _max: { date: true } }),
  ]);
  const compteurs = Object.fromEntries(TYPES_VEILLE.map((t) => [t, 0])) as Record<TypeVeille, number>;
  const dernieres = Object.fromEntries(TYPES_VEILLE.map((t) => [t, null])) as Record<TypeVeille, Date | null>;
  for (const g of parType) {
    compteurs[g.type] = g._count;
    dernieres[g.type] = g._max.date;
  }
  // Dernière entrée d'un type vieille de plus de 12 mois : l'indicateur n'est plus prouvé (calculé ici, pas au rendu)
  const limite = Date.now() - DOUZE_MOIS;
  const anciennes = Object.fromEntries(TYPES_VEILLE.map((t) => [t, dernieres[t] !== null && dernieres[t].getTime() < limite])) as Record<TypeVeille, boolean>;
  return { entrees, compteurs, dernieres, anciennes };
}

// État de chaque type de veille pour le tableau Qualiopi : entrées des 12 derniers mois, dont celles qui disent ce
// qu'elles changent (suite écrite ou action d'amélioration liée)
export async function etatVeille() {
  const depuis = new Date(Date.now() - DOUZE_MOIS);
  const recentes = await prisma.entreeVeille.findMany({
    where: { date: { gte: depuis, lte: new Date() } },
    select: { type: true, suite: true, ameliorationId: true },
  });
  return Object.fromEntries(
    TYPES_VEILLE.map((t) => {
      const duType = recentes.filter((e) => e.type === t);
      return [t, { recentes: duType.length, exploitees: duType.filter((e) => e.suite || e.ameliorationId).length }];
    }),
  ) as Record<TypeVeille, { recentes: number; exploitees: number }>;
}

// Levée dans la transaction pour l'annuler : l'entrée avait déjà son action (autre onglet)
class DejaLiee extends Error {}

export async function enregistrerVeille(entree: unknown, auteurId: string): Promise<Resultat<{ id: string; action: boolean }>> {
  const v = veilleSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Entrée invalide." };
  const { id, creerAction, ...donnees } = v.data;
  if (creerAction && !donnees.suite) return { ok: false, erreur: "Écrivez ce que la veille change pour en faire une action d’amélioration." };
  // Une entrée datée dans le futur compterait comme récente pour toujours (tableau Qualiopi, dossier d'audit)
  if (donnees.date.getTime() > Date.now() + 86_400_000) return { ok: false, erreur: "La date ne peut pas être dans le futur." };
  const champs = { ...donnees, lien: donnees.lien ?? null, suite: donnees.suite ?? null };
  try {
    return await prisma.$transaction(async (tx) => {
      const nouvelleAction = () =>
        tx.actionAmelioration.create({ data: { origine: "veille", description: champs.suite ?? "", statut: "A_FAIRE" }, select: { id: true } });
      if (!id) {
        const action = creerAction ? await nouvelleAction() : null;
        const cree = await tx.entreeVeille.create({ data: { ...champs, auteurId, ...(action ? { ameliorationId: action.id } : {}) }, select: { id: true } });
        return { ok: true as const, donnees: { id: cree.id, action: Boolean(action) } };
      }
      const { count } = await tx.entreeVeille.updateMany({ where: { id }, data: champs });
      if (!count) return { ok: false as const, erreur: "Cette entrée n’existe plus. Rechargez la page." };
      if (!creerAction) return { ok: true as const, donnees: { id, action: false } };
      // Une action seulement si l'entrée n'en a pas encore : le lien se pose sous condition (ameliorationId vide), si bien
      // que deux onglets qui enregistrent en même temps ne créent jamais deux actions (la transaction de l'autre annule)
      const action = await nouvelleAction();
      const lie = await tx.entreeVeille.updateMany({ where: { id, ameliorationId: null }, data: { ameliorationId: action.id } });
      if (!lie.count) throw new DejaLiee();
      return { ok: true as const, donnees: { id, action: true } };
    });
  } catch (erreur) {
    if (erreur instanceof DejaLiee) return { ok: false, erreur: "Cette entrée a déjà son action d’amélioration. Rechargez la page." };
    console.error(`[veille] entrée ${id ?? "nouvelle"} non enregistrée`, erreur);
    return { ok: false, erreur: "L’entrée n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

const idSchema = z.object({ id: z.string().min(1).max(40) });

// Supprime l'entrée ; l'action d'amélioration qui en est née reste au registre (la relation passe à vide)
export async function supprimerVeille(entree: unknown): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Entrée invalide." };
  try {
    const { count } = await prisma.entreeVeille.deleteMany({ where: { id: v.data.id } });
    if (!count) return { ok: false, erreur: "Cette entrée n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[veille] entrée ${v.data.id} non supprimée`, erreur);
    return { ok: false, erreur: "L’entrée n’a pas été supprimée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}
