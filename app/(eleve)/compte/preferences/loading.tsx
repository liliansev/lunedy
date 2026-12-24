import { ChargementOnglet, SqueletteCarte, SqueletteTete } from "@/components/eleve/compte/squelettes";

export default function ChargementPreferences() {
  return (
    <ChargementOnglet>
      <SqueletteTete />
      <SqueletteCarte lignes={["preference", "preference", "preference"]} />
    </ChargementOnglet>
  );
}
