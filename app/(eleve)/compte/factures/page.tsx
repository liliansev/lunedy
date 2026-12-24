import type { Metadata } from "next";
import { ListeFactures } from "@/components/eleve/compte/factures";
import { CorpsOnglet, TeteOnglet } from "@/components/eleve/compte/section-compte";
import { lienPortail, lireCompte } from "@/lib/compte";
import { achatsDeLEleve } from "@/lib/documents-eleve";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Mes factures" };

// Onglet « Factures » de Mon compte (2026-12-11) : un achat par ligne avec sa facture (components/eleve/compte/factures.tsx).
// Factures et résiliation : chez Creem pour une offre, chez Stripe pour le Lab et les achats d'avant (lib/compte.ts).
// L'interface ne nomme aucun prestataire de paiement. Toujours le compte réel, aperçu ou non.
export default async function PageFactures() {
  const utilisateur = await exigerUtilisateur();
  const [compte, achats] = await Promise.all([lireCompte(utilisateur.id), achatsDeLEleve(utilisateur.id)]);
  return (
    <CorpsOnglet>
      <TeteOnglet titre="Factures" />
      <ListeFactures
        achats={achats}
        portailStripe={lienPortail(utilisateur.email)}
        facturesStripe={compte.factures.stripe}
        abonnementStripe={compte.abonnements.stripe}
      />
    </CorpsOnglet>
  );
}
