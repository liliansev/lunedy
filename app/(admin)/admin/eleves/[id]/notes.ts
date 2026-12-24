"use server";

import { revalidatePath } from "next/cache";
import { ajouterNote, ErreurNote, retablirNote, supprimerNote } from "@/lib/notes-fiche";
import { utilisateurCourant } from "@/lib/session";
import type { AjouterNoteInput, NoteSupprimee } from "@/lib/validations/notes-fiche";

// Notes internes de la fiche élève (section « Notes ») : écrire, supprimer, rétablir (« Annuler »). Administration seule.

type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

async function executer<T>(userId: string | null, travail: (adminId: string) => Promise<T>): Promise<Resultat<T>> {
  const admin = await utilisateurCourant();
  if (admin?.role !== "ADMIN") return { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." };
  try {
    const donnees = await travail(admin.id);
    if (userId) revalidatePath(`/admin/eleves/${userId}`);
    return { ok: true, donnees };
  } catch (erreur) {
    if (erreur instanceof ErreurNote) return { ok: false, erreur: erreur.message };
    console.error("[notes]", erreur);
    return { ok: false, erreur: "La note n’a pas été enregistrée. Réessayez dans un instant." };
  }
}

export async function ajouterNoteAction(entree: AjouterNoteInput) {
  return executer(typeof entree.userId === "string" ? entree.userId : null, (adminId) => ajouterNote(entree, adminId));
}

export async function supprimerNoteAction(entree: { id: string; userId: string }) {
  return executer(entree.userId, () => supprimerNote({ id: entree.id }));
}

export async function retablirNoteAction(entree: NoteSupprimee) {
  return executer(entree.userId, () => retablirNote(entree));
}
