import { z } from "zod";
import { saisieAttestationSchema } from "@/lib/validations/attestations";

// Nom affiché sur les questions et dans les listes de l'équipe : espaces resserrés, au moins une lettre.
export const nomSchema = z.object({
  nom: z
    .string()
    // Sans caractères invisibles (espaces de largeur nulle, contrôles), qui contourneraient les noms réservés
    .transform((nom) =>
      nom
        .replace(/\p{Cf}/gu, "")
        .replace(/[\s\p{Cc}]+/gu, " ")
        .trim(),
    )
    .pipe(
      z
        .string()
        .min(2, "Votre nom doit faire au moins 2 caractères.")
        .max(60, "Votre nom doit faire 60 caractères au plus.")
        .regex(/\p{L}/u, "Votre nom doit contenir au moins une lettre."),
    ),
});
export type NomInput = z.input<typeof nomSchema>;

// Profil (« Mon compte », carte de l'accueil) : le nom, puis l'entreprise et l'adresse postale, facultatives,
// imprimées sur les attestations (« Mes documents »)
export const profilSchema = nomSchema.extend(saisieAttestationSchema.shape);
// Saisie du formulaire (champs vides compris) et valeurs validées (champ vide devenu null), envoyées à l'action
export type ProfilInput = z.input<typeof profilSchema>;
export type ProfilValide = z.output<typeof profilSchema>;

export const adresseSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Saisissez une adresse e-mail valide, par exemple prenom@exemple.fr.")),
});
export type AdresseInput = z.input<typeof adresseSchema>;

// L'élève recopie son adresse pour confirmer : la comparaison avec celle du compte se fait côté serveur.
export const suppressionSchema = z.object({
  confirmation: z.string().trim().toLowerCase().min(1, "Recopiez votre adresse e-mail pour confirmer."),
});
export type SuppressionInput = z.input<typeof suppressionSchema>;

// Préférences de « Mon compte » (e-mails de commentaires, enchaînement des vidéos, e-mails de l'équipe envoyés par une
// automatisation), enregistrées une à une.
export const preferenceSchema = z.object({ cle: z.enum(["notifCommentaires", "enchainementAuto", "emailsAutomatisations"]), valeur: z.boolean() });
export type PreferenceInput = z.infer<typeof preferenceSchema>;

// Jeton du lien « Ne plus recevoir ces e-mails » : identifiant de l'élève et signature HMAC (lib/compte.ts).
export const jetonDesabonnementSchema = z
  .string()
  .max(200)
  .regex(/^[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9_-]{43}$/);
