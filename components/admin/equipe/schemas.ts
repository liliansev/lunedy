import { z } from "zod";
import { EMAIL } from "@/lib/typographie";

// Schémas de la page Équipe (/admin/equipe), partagés par le formulaire et les actions : pas de `server-only` ici.

export const ROLES_EQUIPE = ["FORMATEUR", "JURY"] as const;

// Ajouter un formateur ou un juré (épreuves de certification) : même fenêtre, le rôle en plus
export const ajouterMembreSchema = z.object({
  nom: z.string().trim().min(1, "Indiquez le nom de la personne.").max(120, "120 caractères au plus."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200, "200 caractères au plus.")
    .pipe(z.email(`Indiquez une adresse ${EMAIL} valide.`)),
  role: z.enum(ROLES_EQUIPE).default("FORMATEUR"),
  // Passer un compte existant (élève, ou juré qu'on fait formateur) au rôle demandé, après confirmation dans la fenêtre
  confirmer: z.boolean().default(false),
});
export type AjoutMembre = z.input<typeof ajouterMembreSchema>;

export const idEquipeSchema = z.object({ id: z.string().min(1).max(60) });
