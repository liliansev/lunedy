import { ChargementOnglet, SqueletteCarte } from "@/components/eleve/compte/squelettes";

// Onglet Profil : les trois champs et leur bouton, puis l'adresse de connexion. Le titre « Mon compte » et les onglets
// restent affichés (layout.tsx).
export default function ChargementProfil() {
  return (
    <ChargementOnglet>
      <SqueletteCarte lignes={["champ", "adresse"]} />
    </ChargementOnglet>
  );
}
