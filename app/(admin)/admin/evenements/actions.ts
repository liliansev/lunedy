"use server";

import { Prisma } from "@/generated/prisma/client";
import {
  type AutomatisationsDuContenu,
  automatisationsDuContenu,
  desactiverWorkflows,
  refusSuppressionSource,
  verrouillerContenu,
  type WorkflowLie,
} from "@/lib/automatisations-admin";
import { prisma } from "@/lib/db";
import { dateParis } from "@/lib/heure-paris";
import { utilisateurCourant } from "@/lib/session";
import { evenementIdSchema, evenementSchema, modifierEvenementSchema, type EvenementInput } from "@/lib/validations/evenements";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });

async function estAdmin() {
  return (await utilisateurCourant())?.role === "ADMIN";
}

// Groupes d'accès et rediffusion vérifiés, heures de Paris converties en instants.
async function donnees(v: EvenementInput) {
  const tags = [...new Set(v.tags)];
  if (tags.length && (await prisma.tag.count({ where: { cle: { in: tags } } })) !== tags.length)
    return { erreur: "Un groupe d’accès choisi n’existe plus. Rechargez la page." };
  if (v.rediffusionLeconId && !(await prisma.lecon.count({ where: { id: v.rediffusionLeconId, type: "VIDEO" } }))) {
    return { erreur: "La leçon de rediffusion n’existe plus. Choisissez-en une autre." };
  }
  const debut = dateParis(v.jour, v.debut);
  let fin = dateParis(v.jour, v.fin);
  // Fin plus tôt que le début : le lendemain.
  if (fin <= debut) fin = dateParis(new Date(Date.parse(`${v.jour}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10), v.fin);
  if (fin.getTime() - debut.getTime() > 12 * 3_600_000) return { erreur: "Un live dure 12 heures au plus. Vérifiez l’heure de fin." };
  return {
    data: {
      titre: v.titre,
      description: v.description || null,
      debut,
      fin,
      lienMeet: v.lienMeet || null,
      rediffusionLeconId: v.rediffusionLeconId || null,
    },
    tags,
    salles: v.salles,
  };
}

const versSalles = (salles: EvenementInput["salles"]) => salles.map(({ libelle, url }, position) => ({ libelle, url, position }));

export async function creerEvenement(entree: EvenementInput): Promise<Resultat<{ id: string }>> {
  const v = evenementSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const d = await donnees(v.data);
  if ("erreur" in d) return { ok: false, erreur: d.erreur! };
  const cree = await prisma.evenement.create({
    data: { ...d.data, tags: { connect: d.tags.map((cle) => ({ cle })) }, salles: { create: versSalles(d.salles) } },
    select: { id: true },
  });
  return { ok: true, donnees: cree };
}

export async function modifierEvenement(entree: { id: string; evenement: EvenementInput }): Promise<Resultat> {
  const v = modifierEvenementSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const d = await donnees(v.data.evenement);
  if ("erreur" in d) return { ok: false, erreur: d.erreur! };
  try {
    const avant = await prisma.evenement.findUnique({ where: { id: v.data.id }, select: { debut: true } });
    await prisma.evenement.update({
      where: { id: v.data.id },
      data: { ...d.data, tags: { set: d.tags.map((cle) => ({ cle })) }, salles: { deleteMany: {}, create: versSalles(d.salles) } },
    });
    // Live déplacé dans le futur : les rappels demandés repartiront 1 h avant la nouvelle heure, même s'ils étaient déjà
    // envoyés. Un live déplacé dans le passé (correction d'une date passée) ne remet rien à zéro : les rappels repartiraient
    // aussitôt, compteraient dans les e-mails facultatifs du jour (rappelsDuJour) et pourraient bloquer les autres.
    if (avant && avant.debut.getTime() !== d.data.debut.getTime() && d.data.debut.getTime() > Date.now()) {
      await prisma.rappelEvenement.updateMany({ where: { evenementId: v.data.id }, data: { envoyeLe: null, essais: 0 } });
    }
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2025")
      return { ok: false, erreur: "Ce live n’existe plus. Rechargez la page." };
    throw erreur;
  }
  return { ok: true, donnees: null };
}

// Automatisations liées à ce live, lues à l'ouverture de la confirmation de suppression (lib/automatisations-admin.ts)
export async function usageEvenement(entree: { id: string }): Promise<Resultat<AutomatisationsDuContenu>> {
  const v = evenementIdSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  return { ok: true, donnees: await automatisationsDuContenu({ genre: "live", id: v.data.id }) };
}

// Supprimer un live : refusé tant qu'une automatisation part de lui (présence ou absence à ce live : la clé étrangère
// RESTRICT le refuserait, le refus les nomme) ; celles, actives, dont une étape le désigne (condition « a assisté au live »,
// objectif) sont désactivées dans la même transaction (pause : leurs exécutions en route attendent la réactivation).
class LiveDejaSupprime extends Error {}
export async function supprimerEvenement(entree: { id: string }): Promise<Resultat<{ desactivees: WorkflowLie[] }>> {
  const v = evenementIdSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await estAdmin())) return REFUS;
  const contenu = { genre: "live", id: v.data.id } as const;
  try {
    return await prisma.$transaction(async (tx) => {
      await verrouillerContenu(tx, contenu);
      const lies = await automatisationsDuContenu(contenu, tx);
      if (lies.sources.length) return { ok: false as const, erreur: refusSuppressionSource("Ce live", lies.sources) };
      await desactiverWorkflows(
        tx,
        lies.desactivees.map((a) => a.id),
      );
      const { count } = await tx.evenement.deleteMany({ where: { id: v.data.id } });
      if (!count) throw new LiveDejaSupprime();
      return { ok: true as const, donnees: { desactivees: lies.desactivees } };
    });
  } catch (erreur) {
    if (erreur instanceof LiveDejaSupprime) return { ok: false, erreur: "Ce live a déjà été supprimé." };
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2003")
      return { ok: false, erreur: "Une automatisation vient d’être reliée à ce live. Rechargez la page." };
    throw erreur;
  }
}
