import { z } from "zod";

// Société et adresse que l'élève imprime sur ses attestations, réglées dans son profil (« Mon compte ») : facultatives,
// une ligne chacune, sans caractères invisibles. Vides : rien n'est imprimé.
const ligne = (max: number, message: string) =>
  z
    .string()
    .transform((v) =>
      v
        .replace(/\p{Cf}/gu, "")
        .replace(/[\s\p{Cc}]+/gu, " ")
        .trim(),
    )
    .pipe(z.string().max(max, message))
    .transform((v) => (v === "" ? null : v));

export const saisieAttestationSchema = z.object({
  societe: ligne(120, "120 caractères au plus pour l’entreprise."),
  adresse: ligne(200, "200 caractères au plus pour l’adresse."),
});
export type SaisieAttestationInput = z.input<typeof saisieAttestationSchema>;

// Le serveur lit l'entreprise et l'adresse dans le profil de l'élève (depuis le 2026-12-10) : la demande ne les porte plus
export const demandeAttestationSchema = z.object({
  formationId: z.string().min(1).max(40),
  type: z.enum(["INSCRIPTION", "FIN"]),
  // Demandée depuis l'onglet Attestations en aperçu (« Voir en tant que ») : PDF marqué « aperçu », jamais enregistré
  apercu: z.boolean().optional(),
});
export type DemandeAttestationInput = z.input<typeof demandeAttestationSchema>;
