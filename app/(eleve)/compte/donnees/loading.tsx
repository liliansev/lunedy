import { ChargementOnglet, SqueletteCarte, SqueletteTete } from "@/components/eleve/compte/squelettes";

export default function ChargementDonnees() {
  return (
    <ChargementOnglet>
      <div className="grid gap-3">
        <SqueletteTete titre />
        <SqueletteCarte lignes={["bouton"]} />
      </div>
      <div className="grid gap-3">
        <SqueletteTete titre />
        <SqueletteCarte lignes={["bouton"]} />
      </div>
    </ChargementOnglet>
  );
}
