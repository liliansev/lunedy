"use server";

import { renouvelerAdresseAbonnement } from "@/lib/abonnement-agenda";
import type { EtatRappel } from "@/lib/evenements";
import { reglerRappel } from "@/lib/rappels";
import { utilisateurCourant } from "@/lib/session";
import { type RappelInput, rappelSchema } from "@/lib/validations/evenements";

type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Aucune donnée en entrée : l'élève ne renouvelle que sa propre adresse.
export async function changerAdresseAbonnement(): Promise<Resultat<{ adresse: string }>> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: "Session expirée. Reconnectez-vous." };
  return { ok: true, donnees: { adresse: await renouvelerAdresseAbonnement(utilisateur.id) } };
}

export async function changerRappel(entree: RappelInput): Promise<Resultat<{ etat: EtatRappel }>> {
  const v = rappelSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Live introuvable. Rechargez la page." };
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return { ok: false, erreur: "Session expirée. Reconnectez-vous." };
  try {
    const r = await reglerRappel(utilisateur, v.data.evenementId, v.data.actif);
    return r.ok ? { ok: true, donnees: { etat: r.etat } } : r;
  } catch (erreur) {
    console.error(`[rappels] réglage impossible (live ${v.data.evenementId}, élève ${utilisateur.id})`, erreur);
    return { ok: false, erreur: "Le rappel n’a pas été enregistré. Réessayez dans un instant." };
  }
}
