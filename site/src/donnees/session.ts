import type { ImageMetadata } from "astro";
import besoins from "@/assets/ecrans/frise-besoins.webp";
import convention from "@/assets/ecrans/frise-convention.webp";
import documents from "@/assets/ecrans/frise-documents.webp";
import emargement from "@/assets/ecrans/frise-emargement.webp";
import evaluations from "@/assets/ecrans/frise-evaluations.webp";
import froid from "@/assets/ecrans/frise-froid.webp";
import grille from "@/assets/ecrans/frise-grille.webp";
import stagiaires from "@/assets/ecrans/frise-stagiaires.webp";

// Une session, de l'inscription à l'audit : ce que Lunedy garde à chaque étape (offre Qualiopi), avec l'écran qui le montre.
// Les huit captures ont la même taille : les cartes s'alignent.

/** « piece » : ce que l'étape laisse dans le dossier d'audit, vérifié dans lib/qualiopi/dossier.ts */
export type Etape = { quand: string; titre: string; texte: string; piece: string; essai?: { vers: string; nom: string }; ecran: ImageMetadata; alt: string };

export const ETAPES: readonly Etape[] = [
  {
    quand: "À l'inscription",
    titre: "Convention et convocation",
    texte: "La convention suit le payeur : entreprise, OPCO, France Travail. Pour un particulier, c'est un contrat. Votre client la signe en ligne, puis vous.",
    piece: "La convention signée et la convocation, en PDF",
    ecran: convention,
    alt: "Une convention de formation dans Lunedy : la formation, ses dates, le nom du stagiaire et la mention « Signée des deux parties ».",
  },
  {
    quand: "Avant de commencer",
    titre: "Besoins et niveau de départ",
    texte: "Chaque stagiaire répond en ligne au recueil des besoins, puis à l'évaluation d'entrée.",
    piece: "Les réponses et le niveau d'entrée de chacun, en tableau",
    ecran: besoins,
    alt: "Le recueil des besoins sur un téléphone : le niveau de départ, de 1 à 5, puis le temps disponible chaque semaine.",
  },
  {
    quand: "Chaque demi-journée",
    titre: "Émargement",
    texte: "Chacun signe depuis son compte, un lien ou un QR code. Un absent se note, avec son motif.",
    piece: "Une feuille par créneau, avec les tracés, les heures et les absents",
    ecran: emargement,
    alt: "L'émargement d'une session : deux créneaux du 24 décembre, le nombre de signatures reçues et la salle de chaque formateur.",
  },
  {
    quand: "Chaque semaine",
    titre: "Leçons, livrables et temps passé",
    texte: "Le suivi à distance s'écrit pendant que vos stagiaires travaillent.",
    piece: "Un relevé de réalisation par stagiaire, jour par jour",
    ecran: stagiaires,
    alt: "Les stagiaires d'une session : pour chacun, son financement, ses leçons terminées et ses heures.",
  },
  {
    quand: "Le dernier jour",
    titre: "Évaluation de sortie et avis",
    texte: "Les mêmes questions qu'à l'entrée montrent ce que chacun a appris.",
    piece: "Le certificat de réalisation, au modèle du ministère du Travail",
    ecran: evaluations,
    alt: "Les évaluations d'une session : la moyenne du groupe passe de 54,3 % à 85,7 %, puis chaque stagiaire a sa note d'entrée, sa note de sortie et sa progression.",
  },
  {
    quand: "Le jour du jury",
    titre: "Grilles signées",
    texte: "Chaque juré note et signe dans son espace. Seuils et règle de décision sont les vôtres.",
    piece: "Les grilles signées, en PDF",
    essai: { vers: "#jury", nom: "Essayer une grille" },
    ecran: grille,
    alt: "Le résultat d'une grille de jury : 25 points sur 30, cinq compétences validées sur cinq et la mention « Bloc validé ».",
  },
  {
    quand: "90 jours après",
    titre: "Questionnaire à froid",
    texte: "Il part tout seul, quand vos stagiaires ont pris du recul.",
    piece: "Les réponses à froid, à côté des avis du dernier jour",
    ecran: froid,
    alt: "Les réponses au questionnaire à froid : la note moyenne de trois questions, de 4 à 4,5 sur 5, et la réponse écrite d'une stagiaire.",
  },
  {
    quand: "Le jour de l'audit",
    titre: "Un dossier par session",
    texte: "Un seul ZIP réunit les feuilles signées, les documents et les réponses. Vous le téléchargez quand vous voulez.",
    piece: "Une notice qui relie chaque pièce à ses indicateurs",
    ecran: documents,
    alt: "Les documents d'une session : la feuille d'émargement en PDF et le dossier d'audit en ZIP, chacun avec son lien « Télécharger ».",
  },
];
