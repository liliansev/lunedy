// Lancement d'une leçon vidéo sans clic sur le bouton de lecture : en fin de vidéo (« Lancer maintenant » ou fin du
// compte à rebours) et au clic sur le lien d'une leçon (LancementAuClic). La page
// qui part note l'adresse de la leçon à lancer, le lecteur de la page qui arrive la lit et démarre la lecture.
// Mémoire du navigateur seulement (la navigation reste dans la même page, sans paramètre dans l'adresse) ; une page
// rechargée ou rouverte plus tard ne démarre jamais seule. Valable 15 s, effacée dès que la lecture est demandée.

const VALIDITE_MS = 15_000;
let attendu: { chemin: string; le: number } | null = null;

export function annoncerLancement(chemin: string) {
  attendu = { chemin, le: Date.now() };
}

// Vrai si la page `chemin` vient d'être lancée depuis la fin de la leçon précédente. Ne l'efface pas : un effet
// rejoué (mode strict de React) doit encore la trouver ; le lecteur appelle consommerLancement en lançant la lecture,
// pour qu'un retour plus tard à la page (Next la garde, masquée) ne relance rien.
export function lancementAttendu(chemin: string) {
  if (attendu && Date.now() - attendu.le >= VALIDITE_MS) attendu = null;
  return attendu?.chemin === chemin;
}

export function consommerLancement() {
  attendu = null;
}
