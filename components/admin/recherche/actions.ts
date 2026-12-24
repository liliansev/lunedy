"use server";

import { type ResultatAdmin, rechercherAdmin } from "@/lib/recherche-admin";
import { utilisateurCourant } from "@/lib/session";
import { LONGUEUR_MAX, LONGUEUR_MIN, rechercheSchema } from "@/lib/validations/recherche";

type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string; session?: true };

// Palette de recherche de l'administration (⌘K) : sessions, élèves, formations, leçons, offres. Réservée aux administrateurs ;
// même borne de saisie que la recherche de l'élève (lib/validations/recherche.ts).
export async function rechercherDansAdmin(entree: { q: string }): Promise<Resultat<{ resultats: ResultatAdmin[]; total: number }>> {
  const v = rechercheSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: `Saisissez entre ${LONGUEUR_MIN} et ${LONGUEUR_MAX} caractères.` };
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) return { ok: false, erreur: "Votre session a expiré. Reconnectez-vous.", session: true };
    if (utilisateur.role !== "ADMIN") return { ok: false, erreur: "Recherche réservée à l’administration." };
    return { ok: true, donnees: await rechercherAdmin(v.data.q) };
  } catch (erreur) {
    console.error("[recherche admin] palette en échec", erreur);
    return { ok: false, erreur: "La recherche n’a pas abouti. Réessayez dans un instant." };
  }
}
