"use server";

import { prisma } from "@/lib/db";
import { utilisateurCourant } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { type SuggestionEntree, SUGGESTIONS_PAR_JOUR, suggestionSchema } from "@/lib/validations/reglages";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

// « Proposer un sujet de vidéo » (page d'aide) : enregistré dans Suggestion, lu dans /admin/sujets. Au plus
// SUGGESTIONS_PAR_JOUR propositions par élève sur 24 heures glissantes.
export async function proposerSujet(entree: SuggestionEntree): Promise<Resultat> {
  const v = suggestionSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Cette proposition n’est pas valide." };
  let userId: string | null = null;
  try {
    const utilisateur = await utilisateurCourant();
    if (!utilisateur) return { ok: false, erreur: "Votre session a expiré. Reconnectez-vous." };
    userId = utilisateur.id;
    const recentes = await prisma.suggestion.count({ where: { userId: utilisateur.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    if (recentes >= SUGGESTIONS_PAR_JOUR) {
      return {
        ok: false,
        erreur: `Vous avez déjà proposé ${SUGGESTIONS_PAR_JOUR} sujets aujourd’hui, merci${FINE}! Gardez les suivants pour demain.`,
      };
    }
    await prisma.suggestion.create({ data: { userId: utilisateur.id, texte: v.data.texte } });
  } catch (erreur) {
    console.error(`[aide] proposition non enregistrée (${userId ?? "session non lue"})`, erreur);
    return { ok: false, erreur: "Votre proposition n’a pas été enregistrée. Réessayez dans un instant." };
  }
  return { ok: true, donnees: null };
}
