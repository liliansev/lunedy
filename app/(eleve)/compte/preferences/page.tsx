import type { Metadata } from "next";
import { Preferences } from "@/components/eleve/compte/preferences";
import { CorpsOnglet, LIGNE, TeteOnglet } from "@/components/eleve/compte/section-compte";
import { Card } from "@/components/ui/card";
import { lireCompte } from "@/lib/compte";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Préférences" };

// Onglet « Préférences » de Mon compte (2026-12-11) : e-mails et enchaînement des vidéos, chaque interrupteur enregistré
// dès qu'on le bascule (components/eleve/compte/preferences.tsx). Le lien de désabonnement des e-mails y mène
// (/connexion/desabonnement). Toujours le compte réel, aperçu ou non.
export default async function PagePreferences() {
  const utilisateur = await exigerUtilisateur();
  const compte = await lireCompte(utilisateur.id);
  return (
    <CorpsOnglet>
      <TeteOnglet titre="Préférences">Enregistrées dès que vous les changez</TeteOnglet>
      <Card className="gap-0 py-0">
        <Preferences initiales={compte.preferences} ligne={LIGNE} />
      </Card>
    </CorpsOnglet>
  );
}
