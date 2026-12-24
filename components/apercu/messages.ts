// Ce que le compte d'aperçu (lib/apercu.ts) ne fait jamais : rien de public (commentaires, réponses) ni de fichier
// (captures, livrables). Le reste (progression, quiz, thèmes, sujet de projet dans l'espace d'un tag) reste permis.
// Module neutre : refus du serveur (lib/apercu.ts) et avis sous les boutons désactivés (etat-client.ts) disent la même
// phrase.
export const REFUS_APERCU = {
  commentaire: "En aperçu, publier une question ou une réponse est désactivé : revenez à l’admin pour le faire.",
  capture: "En aperçu, joindre une capture est désactivé : revenez à l’admin pour le faire.",
  depot: "En aperçu, déposer un livrable est désactivé : revenez à l’admin pour le faire.",
} as const;
