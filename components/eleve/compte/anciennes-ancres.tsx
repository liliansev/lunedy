import { RenvoiAncres } from "@/components/renvoi-ancres";

// « Mon compte » était une seule page à sections jusqu'au 2026-12-11 : ses ancres (« /compte#preferences » des liens de
// désabonnement d'e-mails déjà partis, « /compte#factures ») mènent maintenant à leur onglet.
const VERS: Record<string, string> = {
  acces: "/compte/acces",
  attestations: "/compte/attestations",
  factures: "/compte/factures",
  preferences: "/compte/preferences",
  donnees: "/compte/donnees",
  suppression: "/compte/donnees#suppression",
};

export function AnciennesAncres() {
  return <RenvoiAncres vers={VERS} />;
}
