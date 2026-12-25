import type { ImageMetadata } from "astro";
import awa from "@/assets/portraits/awa.webp";
import bruno from "@/assets/portraits/bruno.webp";
import linh from "@/assets/portraits/linh.webp";
import maelle from "@/assets/portraits/maelle.webp";
import odile from "@/assets/portraits/odile.webp";
import yanis from "@/assets/portraits/yanis.webp";
import accueil from "@/assets/ecrans/accueil.webp";
import accueilMobile from "@/assets/ecrans/accueil-mobile.webp";
import groupe from "@/assets/ecrans/groupe.webp";
import groupeMobile from "@/assets/ecrans/groupe-mobile.webp";
import jury from "@/assets/ecrans/jury.webp";
import juryMobile from "@/assets/ecrans/jury-mobile.webp";
import parcours from "@/assets/ecrans/parcours.webp";
import parcoursMobile from "@/assets/ecrans/parcours-mobile.webp";
import seance from "@/assets/ecrans/seance.webp";
import seanceMobile from "@/assets/ecrans/seance-mobile.webp";
import lecon from "@/assets/ecrans/lecon.webp";
import leconMobile from "@/assets/ecrans/lecon-mobile.webp";

// Les six personnes de la page. Elles sont imaginées, leurs portraits aussi (docs/portraits.md) : jamais de citation
// ni d'avis à leur nom. Leur nom, leur rôle et leur photo ne s'écrivent qu'ici.

export type Personnage = {
  nom: string;
  prenom: string;
  role: string;
  portrait: ImageMetadata;
  /** Une couleur par personne, la même partout : fond de son portrait, sa place dans la rangée et le tour de son écran */
  couleur: "jaune" | "vert" | "lilas" | "orange" | "rose" | "bleu";
  titre: string;
  texte: string;
  ecran: ImageMetadata;
  ecranMobile: ImageMetadata;
  /** Hauteur gardée de l'écran large, en pixels de l'application : il s'arrête entre deux lignes */
  coupe?: number;
  alt: string;
};

export const PERSONNAGES = {
  awa: {
    nom: "Awa Traoré",
    prenom: "Awa",
    role: "Responsable",
    portrait: awa,
    couleur: "jaune",
    titre: "Awa voit dès le matin ce qui l'attend",
    texte: "Une feuille qui se ferme bientôt, une convention à contresigner, un livrable à corriger : tout est sur sa page d'accueil.",
    ecran: accueil,
    ecranMobile: accueilMobile,
    coupe: 424,
    alt: "Accueil de l'administration dans Lunedy : l'heure à laquelle une feuille d'émargement se ferme, puis les feuilles, les conventions, les questions et les livrables qui attendent un geste.",
  },
  bruno: {
    nom: "Bruno Keller",
    prenom: "Bruno",
    role: "Formateur",
    portrait: bruno,
    couleur: "vert",
    titre: "Bruno signe ses créneaux, puis donne son cours",
    texte: "Son espace ne montre que les sessions qui lui sont confiées. Il peut animer la même session que Maëlle, chacun avec sa salle de visio.",
    ecran: seance,
    ecranMobile: seanceMobile,
    coupe: 346,
    alt: "Espace formateur de Lunedy : le créneau du jour, signé par trois stagiaires sur sept, la salle de Bruno, celle de Maëlle et le bouton « Signer ».",
  },
  maelle: {
    nom: "Maëlle Le Goff",
    prenom: "Maëlle",
    role: "Formatrice",
    portrait: maelle,
    couleur: "lilas",
    titre: "Maëlle suit le même groupe, avec son propre compte",
    texte: "Une session accepte jusqu'à vingt formateurs. Chacun signe les créneaux qu'il anime et tient son profil à jour.",
    ecran: groupe,
    ecranMobile: groupeMobile,
    coupe: 421,
    alt: "Espace formateur de Lunedy : les stagiaires de la session et, pour chacun, le nombre de créneaux signés.",
  },
  yanis: {
    nom: "Yanis Cherif",
    prenom: "Yanis",
    role: "Stagiaire",
    portrait: yanis,
    couleur: "orange",
    titre: "Yanis sait toujours quelle est l'étape suivante",
    texte: "Le créneau du jour est en haut, avec son bouton pour signer. Dessous, ses étapes faites et ses prochains rendez-vous.",
    ecran: parcours,
    ecranMobile: parcoursMobile,
    coupe: 416,
    alt: "Espace stagiaire de Lunedy : le créneau du jour et son bouton « Signer ma présence », trois étapes faites sur quatorze, puis la date de la soutenance.",
  },
  linh: {
    nom: "Linh Phan",
    prenom: "Linh",
    role: "Stagiaire",
    portrait: linh,
    couleur: "rose",
    titre: "Linh reprend sa leçon où elle l'avait laissée",
    texte: "Une page par leçon, sans rien installer. Elle lit, elle passe à la suivante, et sa question reste juste en dessous.",
    ecran: lecon,
    ecranMobile: leconMobile,
    alt: "Une leçon dans Lunedy : son texte, la mention « Terminée » et le bouton « Leçon suivante ».",
  },
  odile: {
    nom: "Odile Fabre",
    prenom: "Odile",
    role: "Jurée",
    portrait: odile,
    couleur: "bleu",
    titre: "Odile note pendant la soutenance",
    texte: "Elle ne voit que les candidats qu'elle évalue. Elle remplit sa grille, puis la signe depuis son téléphone ou son ordinateur.",
    ecran: jury,
    ecranMobile: juryMobile,
    coupe: 386,
    alt: "Espace jury de Lunedy : une compétence de la grille, deux critères notés 1 et 2, le total de 3 sur 6 déjà calculé et la mention « En cours ».",
  },
} satisfies Record<string, Personnage>;

export type ClePersonnage = keyof typeof PERSONNAGES;
