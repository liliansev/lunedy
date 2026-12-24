"use server";

import { LONGUEUR_MAX, LONGUEUR_MIN, type RechercheInput, rechercheSchema } from "@/lib/validations/recherche";
import { type ResultatRecherche, rechercher } from "@/lib/recherche";
import { utilisateurCourant } from "@/lib/session";

// `session` : la session a expiré, la palette propose de se reconnecter plutôt que de réessayer.
type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string; session?: true };

// Résultats montrés dans la palette ; « Voir tous les résultats » mène à la page /recherche.
const DANS_LA_PALETTE = 8;

// Limite de débit de la palette : 30 recherches par minute glissante et par compte, bien au-delà d'une frappe normale
// (une recherche 200 ms après la dernière touche). Tenue en mémoire du processus : le LMS tourne sur un seul serveur
// (VPS), et un redémarrage qui la remet à zéro ne gêne pas. La page /recherche n'y est pas soumise (un chargement par
// recherche).
const FENETRE_MS = 60_000;
const RECHERCHES_PAR_FENETRE = 30;
const recentes = new Map<string, number[]>();

function rechercheAutorisee(userId: string) {
  const maintenant = Date.now();
  const depuis = maintenant - FENETRE_MS;
  const dates = (recentes.get(userId) ?? []).filter((t) => t > depuis);
  const autorisee = dates.length < RECHERCHES_PAR_FENETRE;
  if (autorisee) dates.push(maintenant);
  recentes.set(userId, dates);
  // Ménage : les comptes sans recherche depuis une minute sortent de la table.
  if (recentes.size > 200) for (const [id, d] of recentes) if (!d.length || d.at(-1)! <= depuis) recentes.delete(id);
  return autorisee;
}

// Palette de recherche (⌘K) : les premiers résultats et leur nombre total, mêmes règles d'accès que la page.
export async function rechercherDansLesFormations(entree: RechercheInput): Promise<Resultat<{ resultats: ResultatRecherche[]; total: number }>> {
  const v = rechercheSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: `Saisissez entre ${LONGUEUR_MIN} et ${LONGUEUR_MAX} caractères.` };
  let userId: string | null = null;
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) return { ok: false, erreur: "Votre session a expiré. Reconnectez-vous.", session: true };
    userId = utilisateur.id;
    if (!rechercheAutorisee(utilisateur.id)) return { ok: false, erreur: "Trop de recherches d’affilée, patientez quelques secondes." };
    const { resultats, total } = await rechercher(utilisateur, v.data.q, { limite: DANS_LA_PALETTE, largeurExtrait: 120 });
    return { ok: true, donnees: { resultats, total } };
  } catch (erreur) {
    console.error(`[recherche] palette en échec (${userId ? `élève ${userId}` : "session non lue"})`, erreur);
    return { ok: false, erreur: "La recherche n’a pas abouti. Réessayez dans un instant." };
  }
}
