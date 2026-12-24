import { z } from "zod";
import { DUREE_JOURS_MAX } from "@/lib/durees-offre";
import { dateInsecable, FINE, INSECABLE } from "@/lib/typographie";

// Vente d'une offre par lien de paiement Stripe (lib/offres.ts), partagé entre la page de l'offre, les actions serveur et
// le catalogue de l'élève. Une offre a autant de formules que de façons de payer ; une formule = un mode, un prix, un
// lien. ECHEANCES : paiement en plusieurs fois, un abonnement mensuel que Stripe arrête après la dernière échéance.
export const MODES_VENTE = ["UNIQUE", "MENSUEL", "ANNUEL", "ECHEANCES"] as const;
export type ModeVenteChoisi = (typeof MODES_VENTE)[number];

export const LIBELLE_MODE: Record<ModeVenteChoisi, string> = {
  UNIQUE: "Paiement unique",
  MENSUEL: "Abonnement mensuel",
  ANNUEL: "Abonnement annuel",
  ECHEANCES: "Paiement en plusieurs fois",
};

// Stripe refuse moins de 0,50 € ; au-delà de 10 000 €, un zéro de trop est plus probable qu'une offre.
export const PRIX_MIN_CENTIMES = 100;
export const PRIX_MAX_CENTIMES = 1_000_000;
// Paiement en plusieurs fois : de 2 à 12 échéances mensuelles, chacune d'1 € au moins.
export const ECHEANCES_MIN = 2;
export const ECHEANCES_MAX = 12;
// Période d'essai d'un abonnement mensuel ou annuel : de 1 à 90 jours offerts avant le premier prélèvement. Refusée en
// paiement unique (rien à différer) et en plusieurs fois (la grille des échéances suppose un abonnement qui démarre au
// paiement).
export const ESSAI_MIN = 1;
export const ESSAI_MAX = 90;
export const avecEssai = (mode: ModeVenteChoisi) => mode === "MENSUEL" || mode === "ANNUEL";

// Une échéance : le total divisé par le nombre d'échéances, arrondi au centime inférieur. L'élève ne paie jamais plus
// que le total annoncé ; l'arrondi lui laisse au plus quelques centimes (100 € en 3 fois : 3 × 33,33 €, 99,99 €).
export function montantEcheance(totalCentimes: number, nbEcheances: number) {
  return Math.floor(totalCentimes / nbEcheances);
}

const prixCentimes = z
  .number({ error: "Prix manquant." })
  .int("Le prix se compte en centimes entiers.")
  .min(PRIX_MIN_CENTIMES, "1 € au moins.")
  .max(PRIX_MAX_CENTIMES, "10 000 € au plus.");
const nbEcheances = z
  .number({ error: "Indiquez le nombre d’échéances." })
  .int("Un nombre entier d’échéances.")
  .min(ECHEANCES_MIN, `${ECHEANCES_MIN} échéances au moins.`)
  .max(ECHEANCES_MAX, `${ECHEANCES_MAX} échéances au plus.`);
const essaiJours = z
  .number({ error: "Nombre de jours d’essai invalide." })
  .int("Un nombre entier de jours.")
  .min(ESSAI_MIN, `${ESSAI_MIN} jour au moins.`)
  .max(ESSAI_MAX, `${ESSAI_MAX} jours au plus.`);
const mode = z.enum(MODES_VENTE, { error: "Choisissez un mode de paiement." });
const id = z.string().min(1).max(40);

const ECHEANCE_TROP_PETITE = `Chaque échéance doit faire 1 € au moins${FINE}: augmentez le prix ou réduisez le nombre d’échéances.`;

// Clé d'une formule (Formule.formule), unique par offre : « UNIQUE-12000-0 », « ECHEANCES-12000-3 », « MENSUEL-1500-0-E7 »
// (7 jours d'essai). Deux saisies du même mode, du même prix, du même nombre d'échéances et du même essai désignent la
// même formule (et le même lien de paiement) ; avec ou sans essai, ce sont deux formules.
export function formuleDe(mode: ModeVenteChoisi, prixCentimes: number, nbEcheances?: number | null, essai?: number | null) {
  const base = `${mode}-${prixCentimes}-${mode === "ECHEANCES" ? (nbEcheances ?? 0) : 0}`;
  return avecEssai(mode) && essai ? `${base}-E${essai}` : base;
}

// Action serveur « Ajouter une formule » : le prix arrive déjà en centimes ; le nombre d'échéances seulement en paiement
// en plusieurs fois, les jours d'essai seulement en abonnement mensuel ou annuel.
export const formuleSchema = z
  .object({ offreId: id, prixCentimes, mode, nbEcheances: nbEcheances.nullish(), essaiJours: essaiJours.nullish() })
  .superRefine((v, ctx) => {
    if (v.essaiJours != null && !avecEssai(v.mode))
      ctx.addIssue({ code: "custom", path: ["essaiJours"], message: "L’essai gratuit ne vaut que pour un abonnement mensuel ou annuel." });
    if (v.mode !== "ECHEANCES") {
      if (v.nbEcheances != null) ctx.addIssue({ code: "custom", path: ["nbEcheances"], message: "Le nombre d’échéances ne vaut que pour le paiement en plusieurs fois." });
      return;
    }
    if (v.nbEcheances == null) return void ctx.addIssue({ code: "custom", path: ["nbEcheances"], message: "Indiquez le nombre d’échéances." });
    if (montantEcheance(v.prixCentimes, v.nbEcheances) < PRIX_MIN_CENTIMES) ctx.addIssue({ code: "custom", path: ["nbEcheances"], message: ECHEANCE_TROP_PETITE });
  });
export type FormuleInput = z.infer<typeof formuleSchema>;
// Retirer une formule, ou remettre en vente une formule retirée (son lien d'origine)
export const retraitFormuleSchema = z.object({ formuleId: id });
export const remiseEnVenteSchema = z.object({ formuleId: id });

// Prix saisi en euros (« 49 », « 49,90 », « 1 490 € ») : centimes, ou null si la saisie ne se lit pas.
export function centimesDuPrix(saisie: string) {
  const nettoye = saisie.replace(/[\s  €]/g, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(nettoye)) return null;
  return Math.round(Number(nettoye) * 100);
}

// Nombre d'échéances saisi (« 3 », « 3 fois ») : entier, ou null si la saisie ne se lit pas.
export function nombreDEcheances(saisie: string) {
  const nettoye = saisie.replace(/\s|fois/gi, "");
  return /^\d{1,2}$/.test(nettoye) ? Number(nettoye) : null;
}

// Jours d'essai saisis (« 7 », « 7 jours ») : entier, null si la saisie ne se lit pas ; vide : pas d'essai (undefined).
export function joursDEssai(saisie: string) {
  const nettoye = saisie.replace(/\s|jours?/gi, "");
  if (!nettoye) return undefined;
  return /^\d{1,3}$/.test(nettoye) ? Number(nettoye) : null;
}

// Page de l'offre, « Ajouter une formule » : prix et échéances restent du texte (virgule française), convertis à l'envoi.
export const formulaireVenteSchema = z
  .object({ prix: z.string(), mode, echeances: z.string(), essai: z.string() })
  .superRefine(({ prix, mode, echeances, essai }, ctx) => {
    if (avecEssai(mode)) {
      const jours = joursDEssai(essai);
      if (jours === null || (jours !== undefined && !essaiJours.safeParse(jours).success))
        ctx.addIssue({ code: "custom", path: ["essai"], message: `Saisissez de ${ESSAI_MIN} à ${ESSAI_MAX} jours d’essai, ou laissez vide.` });
    }
    const erreurPrix = (message: string) => ctx.addIssue({ code: "custom", path: ["prix"], message });
    if (!prix.trim()) return void erreurPrix(mode === "ECHEANCES" ? "Saisissez le prix total TTC en euros." : "Saisissez le prix TTC en euros.");
    const centimes = centimesDuPrix(prix);
    if (centimes === null) return void erreurPrix("Saisissez un prix en euros, par exemple 49 ou 49,90.");
    const verifie = prixCentimes.safeParse(centimes);
    if (!verifie.success) return void erreurPrix(verifie.error.issues[0]?.message ?? "Prix invalide.");
    if (mode !== "ECHEANCES") return;

    const erreurEcheances = (message: string) => ctx.addIssue({ code: "custom", path: ["echeances"], message });
    const n = nombreDEcheances(echeances);
    if (n === null) return void erreurEcheances(`Saisissez un nombre d’échéances, de ${ECHEANCES_MIN} à ${ECHEANCES_MAX}.`);
    const nVerifie = nbEcheances.safeParse(n);
    if (!nVerifie.success) return void erreurEcheances(nVerifie.error.issues[0]?.message ?? "Nombre d’échéances invalide.");
    if (montantEcheance(centimes, n) < PRIX_MIN_CENTIMES) erreurEcheances(ECHEANCE_TROP_PETITE);
  });
export type FormulaireVenteInput = z.infer<typeof formulaireVenteSchema>;

// ---------- Inscriptions (lib/ventes.ts) : date de fin et nombre de places, tous deux facultatifs ----------

export const PLACES_MAX = 100_000;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
// Sans heure, la fin tombe à 23 h 59 ce jour-là (heure de Paris).
export const HEURE_FIN_PAR_DEFAUT = "23:59";
const places = z
  .number({ error: "Nombre de places invalide." })
  .int("Un nombre entier de places.")
  .min(1, "1 place au moins.")
  .max(PLACES_MAX, `${PLACES_MAX.toLocaleString("fr-FR")} places au plus.`);

// Nombre de places saisi (« 30 », « 1 000 ») : entier, ou null si la saisie ne se lit pas.
export function placesSaisies(saisie: string) {
  const nettoye = saisie.replace(/[\s  ]/g, "");
  return /^\d{1,6}$/.test(nettoye) ? Number(nettoye) : null;
}

// Page de l'offre : champs date et heure du navigateur, places en texte ; vides = pas de limite. L'action serveur les
// convertit (heure de Paris, lib/vitrines.ts).
export const formulaireInscriptionsSchema = z
  .object({ jour: z.string(), heure: z.string(), places: z.string() })
  .superRefine(({ jour, heure, places: saisie }, ctx) => {
    if (heure.trim() && !jour.trim()) ctx.addIssue({ code: "custom", path: ["jour"], message: "Choisissez aussi la date, ou videz l’heure." });
    if (jour.trim() && !z.iso.date().safeParse(jour.trim()).success) ctx.addIssue({ code: "custom", path: ["jour"], message: "Date invalide." });
    if (heure.trim() && !HEURE.test(heure.trim())) ctx.addIssue({ code: "custom", path: ["heure"], message: "Heure invalide." });
    if (!saisie.trim()) return;
    const n = placesSaisies(saisie);
    if (n === null) return void ctx.addIssue({ code: "custom", path: ["places"], message: "Saisissez un nombre de places, par exemple 30." });
    const verifie = places.safeParse(n);
    if (!verifie.success) ctx.addIssue({ code: "custom", path: ["places"], message: verifie.error.issues[0]?.message ?? "Nombre de places invalide." });
  });
export type FormulaireInscriptionsInput = z.infer<typeof formulaireInscriptionsSchema>;

const JOUR_COURT = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" });
const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Fin des inscriptions, à l'heure de Paris : « 12 nov. à 23:59 », l'année en plus si ce n'est pas celle en cours ; le
// jour ne se sépare pas de son mois.
export function finDesInscriptions(fin: Date, maintenant = new Date()) {
  const annee = ANNEE.format(fin) === ANNEE.format(maintenant) ? "" : ` ${ANNEE.format(fin)}`;
  return dateInsecable(`${JOUR_COURT.format(fin)}${annee}`) + ` à ${HEURE_PARIS.format(fin)}`;
}

// Places restantes en une ligne : « 3 places restantes », « 1 place restante », « aucune place restante ».
export function libellePlacesRestantes(n: number) {
  if (n <= 0) return "aucune place restante";
  return `${n.toLocaleString("fr-FR")} place${n > 1 ? "s" : ""} restante${n > 1 ? "s" : ""}`;
}

const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const EUROS_CENTIMES = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

// « 49 € », « 49,90 € » : les centimes ne s'écrivent que s'il y en a.
export function formaterPrix(centimes: number) {
  return (centimes % 100 ? EUROS_CENTIMES : EUROS).format(centimes / 100);
}

// Paiement en plusieurs fois, en une ligne : « 3 × 166 € », et le total réellement payé quand l'arrondi le change
// (« 3 × 33,33 € (99,99 € au total) »).
export function libelleEcheances(totalCentimes: number, n: number) {
  const echeance = montantEcheance(totalCentimes, n);
  const base = `${n}${INSECABLE}×${INSECABLE}${formaterPrix(echeance)}`;
  return echeance * n === totalCentimes ? base : `${base} (${formaterPrix(echeance * n)} au total)`;
}

// Jours d'essai en clair : « 7 jours offerts », « 1 jour offert ».
export const joursOfferts = (jours: number) => `${jours}${INSECABLE}jour${jours > 1 ? "s" : ""} offert${jours > 1 ? "s" : ""}`;

// Ce que coûte l'offre, en une ligne, toujours le prix d'abord puis le rythme (administration) : « 49 € en une fois »,
// « 9 € par mois », « 90 € par an », « 120 € en 3 fois (3 × 40 €) » (« 100 € en 3 fois (3 × 33,33 €, soit 99,99 €) »
// quand l'arrondi au centime inférieur change le total), « 7 jours offerts, puis 15 € par mois ».
export function libellePrix(centimes: number, mode: ModeVenteChoisi, nbEcheances?: number | null, essaiJours?: number | null) {
  const prix = formaterPrix(centimes);
  if (mode === "ECHEANCES") {
    if (!nbEcheances) return `${prix} en plusieurs fois`;
    const echeance = montantEcheance(centimes, nbEcheances);
    const paye = echeance * nbEcheances;
    const detail = `${nbEcheances}${INSECABLE}×${INSECABLE}${formaterPrix(echeance)}${paye === centimes ? "" : `, soit ${formaterPrix(paye)}`}`;
    return `${prix} en ${nbEcheances}${INSECABLE}fois (${detail})`;
  }
  if (mode === "UNIQUE") return `${prix} en une fois`;
  const periode = `${prix} par ${mode === "MENSUEL" ? "mois" : "an"}`;
  return essaiJours ? `${joursOfferts(essaiJours)}, puis ${periode}` : periode;
}

// Lien de paiement avec un code promo prérempli (paramètre prefilled_promo_code des Payment Links) : Stripe n'y accepte
// que des lettres et des chiffres, sans distinguer les majuscules ; un code invalide est ignoré par la page de paiement.
export const CODE_PROMO_MAX = 40;
export const codePromoSchema = z
  .string()
  .trim()
  .min(1, "Saisissez le code.")
  .max(CODE_PROMO_MAX, `${CODE_PROMO_MAX} caractères au plus.`)
  .regex(/^[A-Za-z0-9]+$/, `Lettres et chiffres seulement${FINE}: Stripe n’accepte rien d’autre dans ce lien.`);
export function lienAvecCode(lienPaiement: string, code: string) {
  const url = new URL(lienPaiement);
  url.searchParams.set("prefilled_promo_code", code);
  return url.toString();
}

// ---------- Offres de l'administration (/admin/offres) : création, tags donnés, participants ----------

// Nom public de l'offre : titre de la vitrine, nom du produit Stripe (page de paiement, factures), unique.
export const NOM_OFFRE_MAX = 120;
export const nomOffreSchema = z.string().trim().min(1, "Donnez un nom à l’offre.").max(NOM_OFFRE_MAX, `${NOM_OFFRE_MAX} caractères au plus.`);
// Groupes d'accès (modèle `Tag`) donnés par l'offre (hors Lab, refusé côté serveur) : un au moins.
export const TAGS_OFFRE_MAX = 20;
const tagsOffre = z
  .array(id)
  .min(1, "Choisissez au moins un groupe d’accès à donner.")
  .max(TAGS_OFFRE_MAX, `${TAGS_OFFRE_MAX} groupes d’accès au plus.`)
  .transform((ids) => [...new Set(ids)]);

// « Nouvelle offre » : un nom, et facultativement les groupes d'accès qu'elle donne (sinon : première étape de sa page,
// Accès) ; tout le reste se règle ensuite sur sa page, étape par étape.
export const creerOffreSchema = z.object({
  nom: nomOffreSchema,
  tags: z
    .array(id)
    .max(TAGS_OFFRE_MAX, `${TAGS_OFFRE_MAX} groupes d’accès au plus.`)
    .transform((ids) => [...new Set(ids)])
    .default([]),
});
export type CreerOffreInput = z.input<typeof creerOffreSchema>;

// « Dupliquer l'offre » : l'offre d'origine et le nom de la copie (unique, vérifié par le serveur)
export const dupliquerOffreSchema = z.object({ offreId: id, nom: nomOffreSchema });
export type DupliquerOffreInput = z.input<typeof dupliquerOffreSchema>;

// Durée de l'accès à un groupe donné par l'offre, en jours, par identifiant de groupe ; un groupe absent n'a pas de fin.
// Une durée donnée pour un groupe qui n'est pas dans `tags` est ignorée (lib/vitrines.ts).
const dureesOffre = z.record(id, z.int().min(1, "Durée invalide.").max(DUREE_JOURS_MAX, "Durée trop longue.")).default({});

export const tagsOffreSchema = z.object({ offreId: id, tags: tagsOffre, durees: dureesOffre });
export type TagsOffreInput = z.input<typeof tagsOffreSchema>;

export const offreIdSchema = z.object({ offreId: id });
// Étape Publication : la vitrine dans le catalogue des élèves (publiée) ou en brouillon
export const publicationVitrineSchema = z.object({ offreId: id, publiee: z.boolean() });
export type PublicationVitrineInput = z.infer<typeof publicationVitrineSchema>;
// Archiver (vrai) ou désarchiver (faux) une offre
export const archiverOffreSchema = z.object({ offreId: id, archive: z.boolean() });

// « Ajouter un participant » : une adresse, le nom d'un nouvel élève (sinon tiré de l'adresse), l'e-mail d'accès.
const emailParticipant = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: `Adresse incomplète${FINE}: vérifiez l’extension du domaine (.fr, .com…).` }));
export const participantSchema = z.object({
  email: emailParticipant,
  nom: z.string().trim().max(120, "120 caractères au plus."),
  inviter: z.boolean(),
});
export type ParticipantInput = z.input<typeof participantSchema>;
export const ajouterParticipantSchema = z.object({ offreId: id, participant: participantSchema });
