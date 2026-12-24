// Noms réservés à l'équipe. Un élève ne prend ni le nom de l'équipe ni un nom qui s'y fait passer : il s'affiche sous
// ses questions et ses réponses. Règle unique, appliquée dans « Mon compte » (le nom est refusé) et à la création d'un
// élève par l'API d'accès ou un paiement Stripe (lib/acces.ts : le nom tiré de l'adresse le remplace).
import { marque } from "@/lib/marque";

// Sans accents, casse, ponctuation ni caractères invisibles : « Équipe Lunedy », « equipe-lunedy » et « Ad\u200Bmin »
// (espace de largeur nulle) se comparent pareil.
const simplifier = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Les racines se cherchent aussi dans le nom sans espaces ni ponctuation (« Équi-pe », « Ad.ministration ») ; les mots
// courts, en entier (« Admin », pas « Adminah »).
// Le nom de la marque configurée (lib/marque.ts) s'y ajoute, en entier et sans espaces : « Formacoop », « Forma Coop ».
const RACINES_RESERVEES = [
  ...new Set([
    "equipe",
    "administra",
    "moderat",
    ...[marque.nom, marque.nomCourt].map((n) => simplifier(n).replace(/ /g, "")).filter((n) => n.length >= 3),
  ]),
];
const MOTS_RESERVES = new Set(["admin", "support", "staff", "team"]);

// `equipe` : noms des comptes administrateurs, qu'aucun élève ne reprend, même sans ces mots.
export function nomReserve(nom: string, equipe: readonly string[]) {
  const simple = simplifier(nom);
  const colle = simple.replace(/ /g, "");
  return (
    simple.split(" ").some((mot) => MOTS_RESERVES.has(mot)) ||
    RACINES_RESERVEES.some((racine) => colle.includes(racine)) ||
    equipe.some((n) => simplifier(n).replace(/ /g, "") === colle)
  );
}
