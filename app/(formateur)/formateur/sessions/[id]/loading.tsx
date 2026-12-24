import { SqueletteSessionFormateur } from "@/components/formateur/squelettes";

// Pendant la navigation vers une session : le squelette de la page, aux mêmes mesures.
export default function ChargementSessionFormateur() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteSessionFormateur />
    </main>
  );
}
