import { redirect } from "next/navigation";

// « Mes documents » est devenu l'onglet « Attestations » de Mon compte. L'adresse reste pour les liens déjà donnés
// (e-mails, favoris).
export default function PageDocuments() {
  redirect("/compte/attestations");
}
