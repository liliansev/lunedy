"use server";

import { prisma } from "@/lib/db";
import { peutSuivreLecon } from "@/lib/formation";
import type { NoteAffichee } from "@/lib/notes";
import { utilisateurCourant } from "@/lib/session";
import { ajouterNoteSchema, supprimerNoteSchema, type AjouterNoteInput } from "@/lib/validations/notes";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const SESSION = { ok: false as const, erreur: "Votre session a expiré. Reconnectez-vous." };
const MAX_NOTES = 300;

// Note ou marque-page : visible par l'élève seul. Un texte posé à un moment où il n'y a qu'un marque-page le complète.
export async function ajouterNote(entree: AjouterNoteInput): Promise<Resultat<{ note: NoteAffichee; remplace: string | null }>> {
  const v = ajouterNoteSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Note invalide." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  const { leconId, texte, secondes } = v.data;
  if (!(await peutSuivreLecon(utilisateur, leconId))) return { ok: false, erreur: "Cette leçon n’est pas accessible." };

  if (secondes !== null) {
    const proche = await prisma.note.findFirst({
      where: { userId: utilisateur.id, leconId, secondes: { gte: secondes - 1, lte: secondes + 1 } },
      select: { id: true, texte: true, secondes: true, createdAt: true },
    });
    if (proche && !texte) return { ok: false, erreur: "Un repère existe déjà à ce moment." };
    if (proche && !proche.texte) {
      const n = await prisma.note.update({ where: { id: proche.id }, data: { texte }, select: { id: true, texte: true, secondes: true, createdAt: true } });
      return { ok: true, donnees: { note: { id: n.id, texte: n.texte, secondes: n.secondes, date: n.createdAt.toISOString() }, remplace: proche.id } };
    }
  }
  if ((await prisma.note.count({ where: { userId: utilisateur.id, leconId } })) >= MAX_NOTES) {
    return { ok: false, erreur: `${MAX_NOTES} notes au plus par leçon. Supprimez-en avant d’en ajouter.` };
  }
  const n = await prisma.note.create({
    data: { userId: utilisateur.id, leconId, texte: texte || null, secondes },
    select: { id: true, texte: true, secondes: true, createdAt: true },
  });
  return { ok: true, donnees: { note: { id: n.id, texte: n.texte, secondes: n.secondes, date: n.createdAt.toISOString() }, remplace: null } };
}

export async function supprimerNote(entree: { id: string }): Promise<Resultat> {
  const v = supprimerNoteSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Note introuvable." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return SESSION;
  // Déjà supprimée (autre onglet, autre appareil) : le résultat voulu est atteint.
  await prisma.note.deleteMany({ where: { id: v.data.id, userId: utilisateur.id } });
  return { ok: true, donnees: null };
}
