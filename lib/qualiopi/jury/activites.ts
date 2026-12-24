// Types d'activité (table Activite) des épreuves de certification avec jury. Sans dépendance : lib/quota-email.ts les
// importe pour compter les e-mails facultatifs.
export const ACTIVITE_JURY = {
  // E-mails : convocation du candidat à son passage, invitation d'un juré (comptés dans les e-mails facultatifs du jour)
  convocation: "qualiopi.jury.convocation",
  invitation: "qualiopi.jury.invitation",
  // Grille rouverte par l'administration (motif, anciennes empreintes), sur le compte du candidat
  rouverte: "qualiopi.jury.rouverte",
  signeJure: "qualiopi.jury.signature_jure",
  signeCandidat: "qualiopi.jury.signature_candidat",
} as const;

// Les deux types d'e-mail du jury, à ajouter aux listes des e-mails facultatifs de lib/quota-email.ts
export const ACTIVITES_EMAILS_JURY = [ACTIVITE_JURY.convocation, ACTIVITE_JURY.invitation] as const;
