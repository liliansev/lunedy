import type { ImageMetadata } from "astro";
import parcours from "@/assets/ecrans/parcours.webp";
import seance from "@/assets/ecrans/seance.webp";
import tableau from "@/assets/ecrans/tableau.webp";
import type { NomIcone } from "./icones";

// Les matières du blog, aux couleurs de l'accueil. Chacune a son renvoi vers l'application, en fin d'article.
export const RUBRIQUES = ["qualiopi", "cours", "gestion"] as const;
export type Rubrique = (typeof RUBRIQUES)[number];

type Fiche = { nom: string; couleur: string; icone: NomIcone; appel: { titre: string; texte: string; ecran: ImageMetadata; alt: string } };

export const RUBRIQUE: Record<Rubrique, Fiche> = {
  qualiopi: {
    nom: "Qualiopi",
    couleur: "menthe",
    icone: "qualiopi",
    appel: {
      titre: "Vos preuves Qualiopi en face des 33 indicateurs",
      texte:
        "Lunedy range ce que vos sessions produisent en face de chaque indicateur, et dit ce qui manque encore. Montrez-nous une de vos formations : nous la regardons ensemble.",
      ecran: tableau,
      alt: "Le suivi Qualiopi dans Lunedy : 19 indicateurs couverts sur 33, 4 à compléter.",
    },
  },
  cours: {
    nom: "Cours",
    couleur: "rose",
    icone: "cours",
    appel: {
      titre: "Vos cours en ligne, à côté de vos sessions",
      texte:
        "Lunedy réunit les leçons, les quiz et les livrables de vos stagiaires, avec leur progression. Montrez-nous une de vos formations : nous la regardons ensemble.",
      ecran: parcours,
      alt: "Le parcours d'un stagiaire dans Lunedy.",
    },
  },
  gestion: {
    nom: "Gestion",
    couleur: "lilas",
    icone: "tarifs",
    appel: {
      titre: "Vos sessions suivies au même endroit",
      texte: "Lunedy suit les stagiaires, l'émargement et les documents de chaque session. Montrez-nous une de vos formations : nous la regardons ensemble.",
      ecran: seance,
      alt: "L'émargement d'une session dans Lunedy, avec les créneaux à signer.",
    },
  },
};
