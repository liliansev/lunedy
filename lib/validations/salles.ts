import { z } from "zod";

// Salles de réunion d'un créneau ou d'un live (modèle LienReunion). Partagé par le navigateur et le serveur.

export const SALLES_MAX = 20;
// Identifiant du lien par défaut (celui du live ou de la session), à côté des salles ajoutées
export const SALLE_PRINCIPALE = "principale";

// Adresse complète en https://, jamais en clair sur http ni avec un mot de passe dedans
export const adresseVisioValide = (v: string) => {
  try {
    const url = new URL(v);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password;
  } catch {
    return false;
  }
};

const id = z.string().min(1).max(40);
const libelle = z.string().trim().min(1, "Donnez un nom à la salle.").max(80, "80 caractères au plus.");
const url = z.string().trim().max(500, "500 caractères au plus.").refine(adresseVisioValide, "Une adresse complète qui commence par https://.");

export const salleLiveSchema = z.object({ id: id.optional(), libelle, url });
export type SalleLiveInput = z.infer<typeof salleLiveSchema>;

// `formateurId` vide : pas de formateur désigné ; `inscriptions` vide : ouverte à tous les stagiaires
export const salleCreneauSchema = salleLiveSchema.extend({ formateurId: z.string().max(40), inscriptions: z.array(id).max(500) });
export type SalleCreneauInput = z.infer<typeof salleCreneauSchema>;

export const sallesLiveSchema = z.array(salleLiveSchema).max(SALLES_MAX, `${SALLES_MAX} salles au plus.`);
export const sallesCreneauSchema = z.array(salleCreneauSchema).max(SALLES_MAX, `${SALLES_MAX} salles au plus.`);
export const choixSalleSchema = z.string().min(1).max(40).nullable().catch(null);
