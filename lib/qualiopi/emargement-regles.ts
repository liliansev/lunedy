import { z } from "zod";
import { partiesParis } from "@/lib/heure-paris";

// Règles pures de l'émargement (sans base ni requête) : fenêtre de signature réglable par organisme, état d'un créneau,
// formateurs qui ont signé ou qui restent, stagiaires attendus. Contrôlées par scripts/qa/emargement.ts.

// ---------- Fenêtre de signature ----------

// Minutes : `avance` avant le début du créneau, `marge` après sa fin. Réglage de l'organisme (Reglages.emargement,
// /admin/reglages/organisme) ; par défaut 15 minutes avant et 30 après (un absent ne signe pas le soir depuis chez lui).
export type FenetreEmargement = { avance: number; marge: number };
export const FENETRE_DEFAUT: FenetreEmargement = { avance: 15, marge: 30 };
export const AVANCES = [0, 5, 10, 15, 30, 60, 120];
export const MARGES = [0, 15, 30, 60, 120, 240, 720, 1440];

export const fenetreEmargementSchema = z.object({
  avance: z.number().int().min(0).max(120),
  marge: z.number().int().min(0).max(1440),
});

// Réglage lu en base : vide ou illisible, la fenêtre par défaut
export function lireFenetre(json: unknown): FenetreEmargement {
  const v = fenetreEmargementSchema.safeParse(json);
  return v.success ? v.data : FENETRE_DEFAUT;
}

// « 30 minutes », « 1 heure », « 24 heures »
export function dureeEnMots(minutes: number) {
  const heures = minutes % 60 === 0 && minutes > 0;
  const n = heures ? minutes / 60 : minutes;
  return `${n}\u00a0${heures ? "heure" : "minute"}${n > 1 ? "s" : ""}`;
}

type Creneau = { debut: Date; fin: Date };
export type EtatCreneau = "signe" | "a_signer" | "a_venir" | "manque";

// Bornes de la fenêtre de signature d'un créneau
export function fenetreSignature(creneau: Creneau, fenetre: FenetreEmargement) {
  return { ouvre: new Date(creneau.debut.getTime() - fenetre.avance * 60_000), ferme: new Date(creneau.fin.getTime() + fenetre.marge * 60_000) };
}

export function etatCreneau(creneau: Creneau, signe: boolean, fenetre: FenetreEmargement, maintenant = new Date()): EtatCreneau {
  if (signe) return "signe";
  const { ouvre, ferme } = fenetreSignature(creneau, fenetre);
  if (maintenant < ouvre) return "a_venir";
  return maintenant <= ferme ? "a_signer" : "manque";
}

// « Rejoindre » une réunion : de 15 minutes avant le début à 30 minutes après la fin, quel que soit le réglage de la
// signature (un organisme qui laisse signer jusqu'au lendemain n'ouvre pas ses salles pour autant)
export const fenetreReunion = (creneau: Creneau) => fenetreSignature(creneau, FENETRE_DEFAUT);
export const creneauOuvert = (creneau: Creneau, maintenant = new Date()) => etatCreneau(creneau, false, FENETRE_DEFAUT, maintenant) === "a_signer";

// Refus d'une signature hors fenêtre, ou null quand elle est ouverte
export function refusFenetre(creneau: Creneau, fenetre: FenetreEmargement, maintenant = new Date()): string | null {
  const etat = etatCreneau(creneau, false, fenetre, maintenant);
  if (etat === "a_venir")
    return fenetre.avance
      ? `La signature de ce créneau ouvre ${dureeEnMots(fenetre.avance)} avant son début.`
      : "La signature de ce créneau ouvre à l’heure de son début.";
  if (etat === "manque")
    return fenetre.marge
      ? `La signature de ce créneau est close\u202f: elle ferme ${dureeEnMots(fenetre.marge)} après la fin.`
      : "La signature de ce créneau est close\u202f: elle ferme à l’heure de la fin.";
  return null;
}

// Tracé assez riche pour valoir signature : au moins 8 points, sur au moins 60 × 20 du cadre de 600 × 200
export function traceSuffisant(trace: string) {
  const nombres = (trace.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (nombres.length < 16) return false;
  const xs = nombres.filter((_, i) => i % 2 === 0);
  const ys = nombres.filter((_, i) => i % 2 === 1);
  return Math.max(...xs) - Math.min(...xs) >= 60 && Math.max(...ys) - Math.min(...ys) >= 20;
}

// ---------- Formateurs d'un créneau ----------

export type FormateurCreneau = { id: string; nom: string };
// `explicites` : ces formateurs sont affectés à ce créneau, chacun doit signer. Sinon, ce sont ceux de la session :
// une signature suffit, faute de savoir lequel était présent.
export type FormateursAttendus = { formateurs: FormateurCreneau[]; explicites: boolean };

export const memeNom = (a: string, b: string) => a.trim().toLocaleLowerCase("fr") === b.trim().toLocaleLowerCase("fr");

export function etatFormateurs(attendus: FormateursAttendus, signatures: { userId: string | null; nomSigne: string }[]) {
  const restants = attendus.formateurs.filter((f) => !signatures.some((s) => (s.userId ? s.userId === f.id : memeNom(s.nomSigne, f.nom))));
  return { restants, complet: signatures.length > 0 && (!attendus.explicites || !restants.length) };
}

// ---------- Stagiaires ----------

// Un stagiaire entré après le créneau, ou sorti avant, n'y est pas attendu. Au jour près : la fiche ne note pas d'heure,
// il est donc attendu à tous les créneaux de son jour d'entrée et de son jour de sortie.
export function raisonNonAttendu(inscrit: { entreeLe: Date | null; sortieLe: Date | null }, creneau: Creneau): "entree" | "sortie" | null {
  if (inscrit.entreeLe && partiesParis(inscrit.entreeLe).jour > partiesParis(creneau.fin).jour) return "entree";
  if (inscrit.sortieLe && partiesParis(inscrit.sortieLe).jour < partiesParis(creneau.debut).jour) return "sortie";
  return null;
}

export const ETATS_ABSENCE = ["non_renseignee", "justifiee", "non_justifiee"] as const;
export type EtatAbsence = (typeof ETATS_ABSENCE)[number];
export const MOTIF_ABSENCE_MAX = 300;

// Absences d'un créneau, par inscription, pour les écrans de l'administration et du formateur
export const absencesParInscription = (
  absences: { inscriptionId: string; justifiee: boolean; motif: string | null }[],
): Record<string, { etat: EtatAbsence; motif: string }> =>
  Object.fromEntries(absences.map((a) => [a.inscriptionId, { etat: a.justifiee ? "justifiee" : "non_justifiee", motif: a.motif ?? "" }]));
