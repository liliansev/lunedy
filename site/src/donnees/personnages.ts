import type { ImageMetadata } from "astro";
import awa from "@/assets/portraits/awa.webp";
import bruno from "@/assets/portraits/bruno.webp";
import linh from "@/assets/portraits/linh.webp";
import maelle from "@/assets/portraits/maelle.webp";
import odile from "@/assets/portraits/odile.webp";
import yanis from "@/assets/portraits/yanis.webp";
import emargement from "@/assets/ecrans/emargement.webp";
import emargementMobile from "@/assets/ecrans/emargement-mobile.webp";
import groupe from "@/assets/ecrans/groupe.webp";
import groupeMobile from "@/assets/ecrans/groupe-mobile.webp";
import jury from "@/assets/ecrans/jury.webp";
import juryMobile from "@/assets/ecrans/jury-mobile.webp";
import parcours from "@/assets/ecrans/parcours.webp";
import parcoursMobile from "@/assets/ecrans/parcours-mobile.webp";
import seance from "@/assets/ecrans/seance.webp";
import seanceMobile from "@/assets/ecrans/seance-mobile.webp";
import signer from "@/assets/ecrans/signer.webp";
import signerMobile from "@/assets/ecrans/signer-mobile.webp";

// Les six personnes de la page. Elles sont imaginées, leurs portraits aussi (docs/portraits.md) : jamais de citation
// ni d'avis à leur nom. Leur nom, leur rôle et leur photo ne s'écrivent qu'ici.

export type Personnage = {
  nom: string;
  prenom: string;
  role: string;
  portrait: ImageMetadata;
  /** La couleur de la rubrique où la personne travaille : fond de son portrait, sa carte et le tour de son écran */
  couleur: "jaune" | "vert" | "rose" | "menthe" | "bleu";
  titre: string;
  texte: string;
  ecran: ImageMetadata;
  ecranMobile: ImageMetadata;
  alt: string;
};

export const PERSONNAGES = {
  awa: {
    nom: "Awa Traoré",
    prenom: "Awa",
    role: "Responsable de formation",
    portrait: awa,
    couleur: "jaune",
    titre: "Awa voit toute la session d'un coup d'œil",
    texte: "Elle ouvre les créneaux, sait qui n'a pas encore signé et télécharge les documents de chaque stagiaire.",
    ecran: emargement,
    ecranMobile: emargementMobile,
    alt: "Écran d'administration de Lunedy : deux créneaux et l'heure de signature de sept stagiaires.",
  },
  bruno: {
    nom: "Bruno Keller",
    prenom: "Bruno",
    role: "Formateur",
    portrait: bruno,
    couleur: "vert",
    titre: "Bruno signe ses créneaux, puis donne son cours",
    texte: "Son espace ne montre que les sessions qui lui sont confiées. Il peut animer la même session que Maëlle, chacun dans sa salle.",
    ecran: seance,
    ecranMobile: seanceMobile,
    alt: "Espace formateur de Lunedy : un créneau à signer maintenant et la présence du groupe.",
  },
  maelle: {
    nom: "Maëlle Le Goff",
    prenom: "Maëlle",
    role: "Formatrice",
    portrait: maelle,
    couleur: "vert",
    titre: "Maëlle suit le même groupe, avec son propre compte",
    texte: "Une session accepte jusqu'à vingt formateurs. Chacun signe les créneaux qu'il anime et tient son profil à jour.",
    ecran: groupe,
    ecranMobile: groupeMobile,
    alt: "Espace formateur de Lunedy : la liste des stagiaires et leurs créneaux signés.",
  },
  yanis: {
    nom: "Yanis Cherif",
    prenom: "Yanis",
    role: "Stagiaire",
    portrait: yanis,
    couleur: "rose",
    titre: "Yanis sait toujours quelle est l'étape suivante",
    texte: "Livret d'accueil, questionnaires, leçons, émargement, épreuve : tout est rangé dans l'ordre, au même endroit.",
    ecran: parcours,
    ecranMobile: parcoursMobile,
    alt: "Espace stagiaire de Lunedy : les étapes de la formation, dont certaines déjà cochées.",
  },
  linh: {
    nom: "Linh Phan",
    prenom: "Linh",
    role: "Stagiaire",
    portrait: linh,
    couleur: "menthe",
    titre: "Linh signe au doigt, sans rien installer",
    texte: "Elle ouvre le lien du créneau ou scanne le QR code affiché en salle. Si tracer est difficile pour elle, elle peut signer sans tracer.",
    ecran: signer,
    ecranMobile: signerMobile,
    alt: "Page d'émargement de Lunedy : le cadre où le stagiaire signe, et le bouton pour signer sans tracer.",
  },
  odile: {
    nom: "Odile Fabre",
    prenom: "Odile",
    role: "Jurée",
    portrait: odile,
    couleur: "bleu",
    titre: "Odile note pendant la soutenance",
    texte: "Elle ne voit que les candidats qu'elle évalue. Le total et la décision se calculent pendant qu'elle remplit la grille.",
    ecran: jury,
    ecranMobile: juryMobile,
    alt: "Espace jury de Lunedy : la fiche d'un candidat et le premier critère de la grille, noté Acquis.",
  },
} satisfies Record<string, Personnage>;

export type ClePersonnage = keyof typeof PERSONNAGES;
