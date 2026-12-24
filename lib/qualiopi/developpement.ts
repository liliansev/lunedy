import "server-only";
import { z } from "zod";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { etatDeveloppement } from "@/lib/qualiopi/echeances-entretiens";
import { actionDeveloppementSchema, statutPersonnelSchema } from "@/lib/validations/qualiopi";

// Développement des compétences de l'équipe (indicateur 22 : « Le prestataire entretient et développe les compétences
// de ses salariés, adaptées aux prestations qu'il délivre »), section Développement de la fiche /admin/equipe/[id].
// Niveau attendu par le guide de lecture V.10 : démontrer la mobilisation des différents leviers de formation et de
// professionnalisation pour l'ensemble de son personnel ; les prestataires indépendants démontrent leur démarche de
// formation continue. Indicateur audité à l'audit de surveillance pour un nouvel entrant.
// - statut de chaque membre de l'équipe : salarié, dirigeant ou indépendant, intervenant extérieur (relève du 21) ;
// - actions datées : entretiens de parcours professionnel (échéances dans lib/qualiopi/echeances-entretiens.ts),
//   formations suivies, échanges ou analyses de pratiques, autres leviers.
// Le tableau Qualiopi dit l'indicateur couvert quand chaque salarié et chaque dirigeant a une action de moins de 12 mois
// et qu'aucun salarié n'a d'entretien en retard.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const ROLES_EQUIPE = ["ADMIN", "FORMATEUR"] as const;
const HORS_EQUIPE = "Ce compte ne fait plus partie de l’équipe. Rechargez la page.";

const estEquipe = async (id: string) => (await prisma.user.count({ where: { id, role: { in: [...ROLES_EQUIPE] } } })) > 0;

// État de chaque membre de l'équipe (hors comptes d'aperçu), pour la liste Équipe et le tableau Qualiopi : deux requêtes
export async function etatDeveloppementEquipe(maintenant = new Date()) {
  const comptes = await prisma.user.findMany({
    where: { role: { in: [...ROLES_EQUIPE] }, ...SANS_APERCU },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      profilIntervenant: { select: { statut: true, embaucheLe: true } },
      actionsDeveloppement: { select: { type: true, date: true } },
    },
  });
  return comptes.map((c) => ({
    id: c.id,
    nom: c.name,
    statut: c.profilIntervenant?.statut ?? null,
    ...etatDeveloppement(
      { statut: c.profilIntervenant?.statut ?? null, embaucheLe: c.profilIntervenant?.embaucheLe ?? null },
      c.actionsDeveloppement,
      maintenant,
    ),
  }));
}

export async function enregistrerStatut(entree: unknown): Promise<Resultat> {
  const v = statutPersonnelSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Statut invalide." };
  const { userId, statut, embaucheLe } = v.data;
  if (embaucheLe && embaucheLe.getTime() > Date.now() + 366 * 86_400_000) return { ok: false, erreur: "Cette date d’embauche est trop lointaine." };
  try {
    if (!(await estEquipe(userId))) return { ok: false, erreur: HORS_EQUIPE };
    await prisma.profilIntervenant.upsert({ where: { userId }, create: { userId, statut, embaucheLe }, update: { statut, embaucheLe } });
    return { ok: true, donnees: null };
  } catch (erreur) {
    console.error(`[developpement] statut de ${userId} non enregistré`, erreur);
    return { ok: false, erreur: "Le statut n’a pas été enregistré. Réessayez dans un instant." };
  }
}

// Ajoute une action, ou la modifie (id donné) : la personne ne change jamais
export async function ecrireAction(entree: unknown, auteur: string): Promise<Resultat<{ id: string }>> {
  const v = actionDeveloppementSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Action invalide." };
  const { id, personneId, ...champs } = v.data;
  // Une action datée dans le futur compterait comme récente pour toujours : un entretien prévu se note une fois tenu
  if (champs.date.getTime() > Date.now() + 86_400_000) return { ok: false, erreur: "La date ne peut pas être dans le futur." };
  const donnees = { ...champs, detail: champs.detail ?? null, lien: champs.lien ?? null };
  try {
    if (!(await estEquipe(personneId))) return { ok: false, erreur: HORS_EQUIPE };
    if (!id) return { ok: true, donnees: await prisma.actionDeveloppement.create({ data: { ...donnees, personneId, auteur }, select: { id: true } }) };
    const { count } = await prisma.actionDeveloppement.updateMany({ where: { id, personneId }, data: donnees });
    if (!count) return { ok: false, erreur: "Cette action n’existe plus. Rechargez la page." };
    return { ok: true, donnees: { id } };
  } catch (erreur) {
    console.error(`[developpement] action ${id ?? "nouvelle"} de ${personneId} non enregistrée`, erreur);
    return { ok: false, erreur: "L’action n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

const idSchema = z.object({ id: z.string().min(1).max(40), personneId: z.string().min(1).max(40) });

export async function supprimerAction(entree: unknown): Promise<Resultat> {
  const v = idSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Action invalide." };
  try {
    if (!(await estEquipe(v.data.personneId))) return { ok: false, erreur: HORS_EQUIPE };
    const { count } = await prisma.actionDeveloppement.deleteMany({ where: { id: v.data.id, personneId: v.data.personneId } });
    if (!count) return { ok: false, erreur: "Cette action n’existe plus. Rechargez la page." };
  } catch (erreur) {
    console.error(`[developpement] action ${v.data.id} non supprimée`, erreur);
    return { ok: false, erreur: "L’action n’a pas été supprimée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}
