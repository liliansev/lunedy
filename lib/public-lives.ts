import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { accesEnCours } from "@/lib/acces-en-cours";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";

// Qui voit quels lives. - Un live qui vise des groupes d'accès : les élèves qui ont un accès actif à l'un d'eux. - Un
// live sans groupe : les élèves qui ont un accès actif à un groupe « Accès aux lives » (Tag.lives). Avant, tout élève
// qui avait un accès, quel qu'il soit, le voyait. - « Lives » dans la navigation : l'élève a l'accès aux lives, ou un
// live récent ou à venir vise l'un de ses groupes (bootcamp). L'administration voit tout. Une seule règle pour la page
// des lives, la recherche, les rappels, le flux d'agenda et « Rejoindre ». Fonction Lives coupée
// (/admin/reglages/fonctions, lib/fonctions-base.ts) : personne ne voit aucun live, administration comprise (son espace
// élève aussi), et « Lives » n'est nulle part.

// Les lives passés restent sur la page 90 jours (lib/evenements.ts, PASSES_JOURS) : au-delà, un live qui visait un
// groupe ne suffit plus à garder « Lives » dans la navigation.
const RECENT_JOURS = 90;

type Lecteur = { id: string; role: "ADMIN" | "ELEVE" | "FORMATEUR" };

const actifs = (userId: string, maintenant: Date) => ({ userId, ...accesActif(maintenant) }) satisfies Prisma.AccesWhereInput;

// L'élève a un accès actif à un groupe « Accès aux lives ».
export async function aLAccesAuxLives(userId: string) {
  return (await accesEnCours(userId)).some((a) => a.tag.lives);
}

// Aucun live : le filtre d'une fonction Lives coupée
export const AUCUN_LIVE = { id: { in: [] } } satisfies Prisma.EvenementWhereInput;

// Filtre des lives qu'un élève voit. `accesLives` : la lecture de aLAccesAuxLives, quand l'appelant l'a déjà.
export async function filtreLivesEleve(userId: string, maintenant = new Date(), accesLives?: boolean): Promise<Prisma.EvenementWhereInput> {
  if (!(await fonctionActive("lives"))) return AUCUN_LIVE;
  const deSesGroupes: Prisma.EvenementWhereInput = { tags: { some: { acces: { some: actifs(userId, maintenant) } } } };
  return (accesLives ?? (await aLAccesAuxLives(userId))) ? { OR: [{ tags: { none: {} } }, deSesGroupes] } : deSesGroupes;
}

// « Lives » dans la navigation de l'élève et sa page des lives : lu une fois par requête (la barre latérale, le tiroir
// et la barre d'onglets l'affichent tous).
export const voitLesLives = cache(async (lecteur: Lecteur): Promise<boolean> => {
  if (!(await fonctionActive("lives"))) return false;
  if (lecteur.role === "ADMIN") return true;
  const maintenant = new Date();
  if (await aLAccesAuxLives(lecteur.id)) return true;
  const recent = new Date(maintenant.getTime() - RECENT_JOURS * 86_400_000);
  const live = await prisma.evenement.findFirst({
    where: { fin: { gte: recent }, tags: { some: { acces: { some: actifs(lecteur.id, maintenant) } } } },
    select: { id: true },
  });
  return live !== null;
});

// Accès aux lives d'un élève, pour le lui dire (« Mon compte ») : null s'il n'en a pas ; sinon sa fin, la plus lointaine
// de ses accès aux groupes « Accès aux lives », ou `fin` à null quand l'un d'eux n'en a pas.
export async function accesAuxLives(userId: string): Promise<{ fin: Date | null } | null> {
  if (!(await fonctionActive("lives"))) return null;
  const acces = (await accesEnCours(userId)).filter((a) => a.tag.lives);
  if (!acces.length) return null;
  if (acces.some((a) => a.fin === null)) return { fin: null };
  return { fin: acces.reduce<Date | null>((max, a) => (a.fin && (!max || a.fin > max) ? a.fin : max), null) };
}
