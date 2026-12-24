"use server";

import { after } from "next/server";
import type { z } from "zod";
import { alerterNouvelleReclamation, creerReclamationEleve } from "@/lib/qualiopi/reclamations";
import { utilisateurCourant } from "@/lib/session";
import type { reclamationEleveSchema } from "@/lib/validations/qualiopi";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Réclamation d'un stagiaire connecté (/reclamation, indicateur 31) : enregistrée (validation Zod en première ligne de
// creerReclamationEleve), journalisée sur sa fiche, puis l'adresse de contact des réglages est alertée après la réponse.
// En aperçu de l'espace élève, rien ne part.
export async function deposerReclamation(entree: z.input<typeof reclamationEleveSchema>): Promise<Resultat<{ id: string }>> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: "Votre session a expiré. Reconnectez-vous." };
  if (utilisateur.apercu) return { ok: false, erreur: "En aperçu de l’espace élève, la réclamation n’est pas envoyée." };
  const r = await creerReclamationEleve(utilisateur, entree);
  if (r.ok) after(() => alerterNouvelleReclamation(r.donnees.id));
  return r;
}
