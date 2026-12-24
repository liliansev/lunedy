import { ChargementOnglet, SqueletteListe, SqueletteTete } from "@/components/eleve/compte/squelettes";

export default function ChargementAttestations() {
  return (
    <ChargementOnglet>
      <SqueletteTete />
      <SqueletteListe lignes={2} />
    </ChargementOnglet>
  );
}
