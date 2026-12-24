// Un seul réglage ouvre le site au public : SITE_OUVERT=1 à la compilation. Sans lui, la page porte « noindex » et
// l'image (deploy/site) demande un code.
import { SITE_OUVERT } from "astro:env/server";
import { CONTACT, EDITEUR, LIEU_DU_SERVEUR, TELEPHONE } from "./editeur";
import { LIEN_DEMO } from "./site";

export const OUVERT = SITE_OUVERT === "1";

const MANQUES = [
  !EDITEUR && "l'éditeur (src/donnees/editeur.ts)",
  !CONTACT && "l'adresse de contact (src/donnees/editeur.ts)",
  !TELEPHONE && "le téléphone (src/donnees/editeur.ts)",
  !LIEU_DU_SERVEUR && "le lieu du serveur (src/donnees/editeur.ts)",
  LIEN_DEMO.includes("augmentes") && "un lien de réservation propre à Lunedy (src/donnees/site.ts)",
].filter(Boolean);

if (OUVERT && MANQUES.length) throw new Error(`Le site ne peut pas ouvrir, il manque : ${MANQUES.join(", ")}.`);
