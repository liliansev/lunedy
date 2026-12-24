import { SqueletteMesPassages } from "@/components/jury/squelettes";

// Pendant la navigation vers « Mes passages » : le squelette de la page, aux mêmes mesures.
export default function ChargementMesPassages() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteMesPassages />
    </main>
  );
}
