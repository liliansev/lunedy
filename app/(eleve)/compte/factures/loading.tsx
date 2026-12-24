import { ChargementOnglet, SqueletteListe } from "@/components/eleve/compte/squelettes";

export default function ChargementFactures() {
  return (
    <ChargementOnglet>
      <SqueletteListe lignes={1} droite />
    </ChargementOnglet>
  );
}
