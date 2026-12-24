import { ETATS_ABSENCE, MOTIF_ABSENCE_MAX } from "@/lib/qualiopi/emargement-regles";
import { z } from "zod";
import { sallesCreneauSchema } from "@/lib/validations/salles";
import { adresseVisioValide, MODALITES_SESSION, traceSignatureSchema } from "@/lib/validations/qualiopi";

// Schémas propres aux écrans des sessions (formulaires saisis en heure de Paris, entrées des actions qui ne sont pas
// dans lib/validations/qualiopi.ts). Partagés par le navigateur et les actions : pas de `server-only` ici.

const id = z.string().min(1).max(40);
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date.");
const heure = z.string().regex(/^\d{2}:\d{2}$/, "Indiquez une heure.");

// Fenêtre « Nouvelle session » / « Modifier la session » : dates et heures de Paris, durée en texte (virgule acceptée)
export const formulaireSessionSchema = z
  .object({
    formationId: z.string().min(1, "Choisissez une formation."),
    nom: z.string().trim().min(1, "Donnez un nom à la session.").max(200, "200 caractères au plus."),
    jourDebut: jour,
    heureDebut: heure,
    jourFin: jour,
    heureFin: heure,
    modalite: z.enum(MODALITES_SESSION),
    lieu: z.string().trim().max(300, "300 caractères au plus."),
    dureeHeures: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+([.,]\d+)?$/.test(v) && Number(v.replace(",", ".")) <= 10000), "Une durée en heures, par exemple 21 ou 3,5."),
    formateurNom: z.string().trim().max(200, "200 caractères au plus."),
    // Comptes formateurs choisis (identifiants), dans l'ordre du choix
    formateursIds: z.array(z.string().min(1).max(40)).max(20, "20 formateurs au plus."),
    // Parmi eux, les référents : ils organisent aussi les créneaux et les salles
    referentsIds: z.array(z.string().min(1).max(40)).max(20),
    horaires: z.string().trim().max(300, "300 caractères au plus."),
    lienVisio: z
      .string()
      .trim()
      .max(500, "500 caractères au plus.")
      .refine((v) => v === "" || adresseVisioValide(v), "Une adresse complète qui commence par https://."),
    notes: z.string().trim().max(4000, "4 000 caractères au plus."),
  })
  .refine((v) => `${v.jourFin}T${v.heureFin}` >= `${v.jourDebut}T${v.heureDebut}`, { message: "La fin précède le début.", path: ["jourFin"] });
export type FormulaireSession = z.infer<typeof formulaireSessionSchema>;

// Fenêtre d'un créneau d'émargement : un jour, deux heures, un intitulé, un live lié facultatif
export const formulaireCreneauSchema = z
  .object({
    jour,
    debut: heure,
    fin: heure,
    intitule: z.string().trim().max(200, "200 caractères au plus."),
    evenementId: z.string(),
    // Formateurs affectés (aucun : tous ceux de la session) et salles de réunion
    formateursIds: z.array(z.string().min(1).max(40)).max(20, "20 formateurs au plus."),
    salles: sallesCreneauSchema,
  })
  .refine((v) => v.fin > v.debut, { message: "La fin doit suivre le début.", path: ["fin"] });
export type FormulaireCreneau = z.infer<typeof formulaireCreneauSchema>;

// Panneau d'une inscription : dates au jour près (heure de Paris), heures retenues en texte
export const formulaireInscriptionSchema = z.object({
  statut: z.enum(["INSCRIT", "EN_COURS", "TERMINEE", "ABANDON"]),
  financement: z.enum(["CPF", "OPCO", "FRANCE_TRAVAIL", "ENTREPRISE", "PERSONNEL", "AUTRE"]),
  numeroDossier: z.string().trim().max(100, "100 caractères au plus."),
  entreprise: z.string().trim().max(200, "200 caractères au plus."),
  entreeLe: z.string(),
  sortieLe: z.string(),
  motifSortie: z.string().trim().max(500, "500 caractères au plus."),
  besoinsAdaptation: z.string().trim().max(2000, "2 000 caractères au plus."),
  heuresRealisees: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+([.,]\d+)?$/.test(v) && Number(v.replace(",", ".")) <= 10000), "Un nombre d’heures, par exemple 14 ou 7,5."),
  // Catégorie au bilan pédagogique et financier : vide = déduite du financement
  typeStagiaire: z.enum(["", "SALARIE", "APPRENTI", "DEMANDEUR_EMPLOI", "PARTICULIER", "AUTRE"]),
  // Tarif TTC en euros (virgule acceptée, deux décimales au plus)
  tarif: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,7}([.,]\d{1,2})?$/.test(v.replace(/\s/g, "")), "Un montant en euros, par exemple 1200 ou 1 450,50."),
  entrepriseSiret: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{14}$/.test(v.replace(/\s/g, "")), "Le SIRET compte 14 chiffres."),
  entrepriseAdresse: z.string().trim().max(300, "300 caractères au plus."),
  entrepriseContact: z.string().trim().max(200, "200 caractères au plus."),
});
export type FormulaireInscription = z.infer<typeof formulaireInscriptionSchema>;

export const idSchema = z.object({ id });
export const chercherComptesSchema = z.object({ sessionId: id, q: z.string().trim().max(100) });
export const inscrireSchema = z.object({
  sessionId: id,
  userIds: z.array(id).min(1, "Choisissez au moins un élève.").max(100, "100 élèves au plus à la fois."),
});
export const signerFormateurSchema = z.object({
  creneauId: id,
  // Compte d'un formateur attendu ; vide pour un intervenant sans compte, reconnu à son nom
  formateurId: id.nullable(),
  nom: z.string().trim().min(1, "Indiquez le nom du formateur.").max(200, "200 caractères au plus."),
  trace: traceSignatureSchema,
});
export const lienCreneauSchema = z.object({ sessionId: id, creneauId: id });
export const absencesSchema = z.object({
  sessionId: id,
  creneauId: id,
  saisies: z
    .array(z.object({ inscriptionId: id, etat: z.enum(ETATS_ABSENCE), motif: z.string().max(MOTIF_ABSENCE_MAX, `${MOTIF_ABSENCE_MAX} caractères au plus.`) }))
    .min(1)
    .max(500),
});
export const relancerSchema = z.object({ inscriptionId: id });
export const convoquerSchema = z.object({ inscriptionId: id });
export const demandeSignatureSchema = z.object({ id });

// « 1 450,50 » → 145050 centimes ; vide → null
export const centimesOuNull = (v: string) => {
  const t = v.replace(/\s/g, "").replace(",", ".");
  return t === "" ? null : Math.round(Number(t) * 100);
};

// « 3,5 » ou « 3.5 » → 3.5 ; vide → null
export const nombreOuNull = (v: string) => (v.trim() === "" ? null : Number(v.trim().replace(",", ".")));
