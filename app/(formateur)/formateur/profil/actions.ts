"use server";

import { enregistrerProfil } from "@/lib/qualiopi/intervenants";
import { exigerFormateur } from "@/lib/session";

// Profil de compétences rempli par l'intervenant lui-même (/formateur/profil) : toujours le sien, quel que soit l'userId
// envoyé ; validation et écriture dans lib/qualiopi/intervenants.ts, comme depuis la fiche admin.
export async function enregistrerMonProfil(entree: unknown) {
  const utilisateur = await exigerFormateur();
  if (typeof entree !== "object" || entree === null) return { ok: false as const, erreur: "Profil invalide." };
  return enregistrerProfil({ ...entree, userId: utilisateur.id });
}
