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
  couleur: "jaune" | "vert" | "rose" | "bleu";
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
    role: "Responsable formation",
    portrait: awa,
    couleur: "jaune",
    titre: "Awa voit toute la session d'un coup d'œil",
    texte: "Elle ouvre les créneaux, sait qui n'a pas encore signé et télécharge les documents de chaque stagiaire.",
    ecran: emargement,
    ecranMobile: emargementMobile,
    alt: "Émargement d'une session dans Lunedy : l'heure de signature de chaque stagiaire, et la mention « Non signé » pour qui n'a pas encore signé.",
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
    alt: "Espace formateur de Lunedy : l'onglet Émargement d'une session, avec le créneau en cours et son bouton « Signer », puis le créneau passé, signé par sept stagiaires sur sept.",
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
    alt: "Espace formateur de Lunedy : les stagiaires de la session et, pour chacun, le nombre de créneaux signés.",
  },
  yanis: {
    nom: "Yanis Cherif",
    prenom: "Yanis",
    role: "Stagiaire",
    portrait: yanis,
    couleur: "rose",
    titre: "Yanis sait toujours quelle est l'étape suivante",
    texte: "Le cours du moment est en haut : il rejoint la réunion et signe sa présence. Dessous, ses étapes faites et la date de son épreuve.",
    ecran: parcours,
    ecranMobile: parcoursMobile,
    alt: "Espace stagiaire de Lunedy : l'atelier en cours, avec ses boutons pour rejoindre la réunion et signer sa présence, quatre étapes faites sur neuf et la date de l'épreuve.",
  },
  linh: {
    nom: "Linh Phan",
    prenom: "Linh",
    role: "Stagiaire",
    portrait: linh,
    couleur: "rose",
    titre: "Linh signe au doigt, sans rien installer",
    texte:
      "Elle ouvre le lien du créneau, ou scanne le QR code affiché à l'écran ou en salle. Si tracer est difficile pour elle, elle peut signer sans tracer.",
    ecran: signer,
    ecranMobile: signerMobile,
    alt: "Page d'émargement de Lunedy : une signature tracée dans le cadre, le bouton « Signer sans tracer » et le bouton pour valider.",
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
    alt: "Espace jury de Lunedy : une compétence de la grille, deux critères notés 1 et 2, le total de 3 sur 6 déjà calculé et la mention « En cours ».",
  },
} satisfies Record<string, Personnage>;

export type ClePersonnage = keyof typeof PERSONNAGES;
