// Ce qui existe et ce qui arrive. Une fonction ne passe en « disponible » qu'une fois dans l'application :
// le reste de la page ne montre que des fonctions de la première liste.

export type Fonction = { nom: string; detail: string; etat: "disponible" | "a-venir"; offre: "formation" | "qualiopi" };

export const FONCTIONS: readonly Fonction[] = [
  { nom: "Cours en ligne", detail: "Vidéo, texte, quiz, check-list, livrable corrigé", etat: "disponible", offre: "formation" },
  { nom: "Vente et accès", detail: "Pages de vente, Stripe ou Creem, plusieurs fois", etat: "disponible", offre: "formation" },
  { nom: "Lives", detail: "Agenda, rappels par e-mail, rediffusions", etat: "disponible", offre: "formation" },
  { nom: "Automatisations", detail: "Relances, e-mails, accès donnés ou retirés", etat: "disponible", offre: "formation" },
  { nom: "Émargement", detail: "Signé dans le navigateur, créneau par créneau", etat: "disponible", offre: "qualiopi" },
  { nom: "Documents PDF", detail: "Conventions, convocations, certificats, relevés", etat: "disponible", offre: "qualiopi" },
  { nom: "Jurys", detail: "Convocations, grilles, notes et signatures", etat: "disponible", offre: "qualiopi" },
  { nom: "Bilan pédagogique et financier", detail: "Les cadres calculables sont remplis", etat: "disponible", offre: "qualiopi" },
  { nom: "Signature en ligne des conventions", detail: "Aujourd'hui, le PDF se signe à part", etat: "a-venir", offre: "qualiopi" },
  { nom: "Émargement par QR code", detail: "Un code affiché en salle, à scanner", etat: "a-venir", offre: "qualiopi" },
  { nom: "Un lien de visio par créneau", detail: "Aujourd'hui, un seul lien par session", etat: "a-venir", offre: "qualiopi" },
  { nom: "Lien avec votre facturation", detail: "Qonto, Pennylane et d'autres. Lunedy ne fait ni devis ni facture", etat: "a-venir", offre: "formation" },
  { nom: "Reprise depuis un tableur", detail: "Pour arriver avec tous vos stagiaires", etat: "a-venir", offre: "formation" },
];

export const DISPONIBLES = FONCTIONS.filter((f) => f.etat === "disponible");
export const A_VENIR = FONCTIONS.filter((f) => f.etat === "a-venir");
