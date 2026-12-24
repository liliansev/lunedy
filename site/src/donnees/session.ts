// Une session, de l'inscription à l'audit : ce que Lunedy garde à chaque étape (offre Qualiopi).

export type Etape = { quand: string; titre: string; texte: string };

export const ETAPES: readonly Etape[] = [
  {
    quand: "À l'inscription",
    titre: "Convention, contrat et convocation",
    texte: "Les PDF se remplissent avec les informations de la session. La convention ou le contrat se signe en ligne : votre client, puis vous.",
  },
  { quand: "Avant de commencer", titre: "Besoins et niveau de départ", texte: "Chaque stagiaire répond en ligne au recueil des besoins, puis à l'évaluation d'entrée." },
  {
    quand: "Lundi, 9 h",
    titre: "Émargement",
    texte: "Chacun signe depuis son compte, un lien ou un QR code. Lunedy garde le tracé, l'heure, l'adresse IP et une empreinte.",
  },
  { quand: "Chaque semaine", titre: "Leçons, livrables et temps passé", texte: "Le suivi à distance s'écrit pendant que vos stagiaires travaillent." },
  { quand: "Le dernier jour", titre: "Évaluation de sortie et avis", texte: "Les mêmes questions qu'à l'entrée montrent ce que chacun a appris." },
  { quand: "Le jour du jury", titre: "Grilles signées", texte: "Chaque juré note et signe dans son espace, et la grille sort en PDF." },
  { quand: "90 jours après", titre: "Questionnaire à froid", texte: "Il part tout seul, quand vos stagiaires ont pris du recul." },
  { quand: "Le jour de l'audit", titre: "Un dossier par session", texte: "Un seul ZIP réunit les feuilles signées, les documents, les réponses et les réclamations." },
];
