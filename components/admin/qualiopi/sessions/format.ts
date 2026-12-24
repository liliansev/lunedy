import { type FenetreEmargement, fenetreSignature } from "@/lib/qualiopi/emargement-regles";
import { dateInsecable, FINE, INSECABLE } from "@/lib/typographie";

// Écritures des dates des sessions, en heure de Paris (serveur et navigateur).

const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const JOUR_AN = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const JOUR_SEMAINE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" });

export const jourCourt = (d: Date) => dateInsecable(JOUR.format(d));
export const jourAvecAnnee = (d: Date) => dateInsecable(JOUR_AN.format(d));
export const heure = (d: Date) => HEURE.format(d);
export const jourSemaine = (d: Date) => dateInsecable(JOUR_SEMAINE.format(d));

// « 12 janv. au 14 mars 2027 », « 3 au 5 déc. 2026 » (le jour seul quand le mois et l'année se répètent)
export function periode(debut: Date, fin: Date) {
  const memeAnnee = ANNEE.format(debut) === ANNEE.format(fin);
  if (jourAvecAnnee(debut) === jourAvecAnnee(fin)) return jourAvecAnnee(debut);
  return `${memeAnnee ? jourCourt(debut) : jourAvecAnnee(debut)} au${INSECABLE}${jourAvecAnnee(fin)}`;
}

// « 9:00 à 12:30 »
export const plageHoraire = (debut: Date, fin: Date) => `${heure(debut)} à${INSECABLE}${heure(fin)}`;

// « 14 h », « 3,5 h »
export const heures = (h: number) => `${nombreHeures(h)}${INSECABLE}h`;
// « 14 », « 3,5 » : le nombre seul, pour le poser en mono et laisser l'unité en Inter
export const nombreHeures = (h: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(h);

// Convention ou contrat d'une inscription, d'après ses données enregistrées : le lien, ou la raison pour laquelle le
// document ne se produit pas. Reprend les manques d'un stagiaire de `manquesConvention` (lib/qualiopi/documents) ;
// le serveur reste juge (identité de l'organisme, mention de TVA), et son refus s'affiche alors en clair.
export function etatConvention(i: {
  modele: "convention" | "contrat" | null;
  tarifCentimes: number | null;
  entreprise: string | null;
  financement: string;
}): { lien: true } | { lien: false; mention: string } {
  if (!i.modele) return { lien: false, mention: `Pas de convention${FINE}: conditions de Mon Compte Formation` };
  const nom = i.modele === "contrat" ? "Contrat" : "Convention";
  const manques = [
    i.tarifCentimes === null ? "tarif" : null,
    i.modele === "convention" && i.financement !== "FRANCE_TRAVAIL" && !i.entreprise ? "raison sociale" : null,
  ].filter(Boolean);
  return manques.length ? { lien: false, mention: `${nom}${FINE}: ${manques.join(" et ")} à renseigner` } : { lien: true };
}

// « 47 % »
export const taux = (n: number, sur: number) => `${sur ? Math.round((n / sur) * 100) : 0}${FINE}%`;

// « Signature ouverte de 8:45 à 12:30 », avec le jour de fermeture s'il n'est pas celui de l'ouverture
export function phraseOuverture(creneau: { debut: Date; fin: Date }, fenetre: FenetreEmargement) {
  const { ouvre, ferme } = fenetreSignature(creneau, fenetre);
  const autreJour = jourAvecAnnee(ouvre) !== jourAvecAnnee(ferme);
  return `Signature ouverte de ${heure(ouvre)} à ${heure(ferme)}${autreJour ? ` le ${jourAvecAnnee(ferme)}` : ""}`;
}

// Heure où la signature d'un créneau se ferme, tant qu'elle est ouverte ; le jour s'y ajoute si ce n'est plus aujourd'hui
export function heureFermeture(creneau: { debut: Date; fin: Date }, fenetre: FenetreEmargement, maintenant = new Date()): string | null {
  const { ouvre, ferme } = fenetreSignature(creneau, fenetre);
  if (maintenant < ouvre || maintenant > ferme) return null;
  return jourAvecAnnee(maintenant) === jourAvecAnnee(ferme) ? heure(ferme) : `${heure(ferme)} le ${jourCourt(ferme)}`;
}
