// Appel d'une action serveur qui lève une exception (et non un `{ ok: false }` renvoyé par le serveur, dont le message
// s'affiche tel quel). Le cas le plus courant : un onglet resté ouvert pendant un déploiement appelle une action qui
// n'existe plus. Recharger la page le règle, et ne gêne pas les autres cas (coupure réseau, erreur imprévue).
export const ACTION_ECHOUEE = "L’action n’a pas abouti. Rechargez la page puis réessayez.";

// Journalise l'exception dans la console du navigateur et rend le message à montrer. `ou` : l'écran ou le geste
// (« réglages, liens », « palette de recherche »), pour retrouver l'appel dans la console.
export function echecAction(ou: string, erreur: unknown) {
  console.error(`[${ou}] l’appel de l’action serveur a échoué`, erreur);
  return ACTION_ECHOUEE;
}
