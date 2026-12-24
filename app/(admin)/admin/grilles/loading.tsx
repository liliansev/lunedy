import { SqueletteGrilles } from "@/components/admin/qualiopi/jury/squelettes-grilles";

// Pendant la navigation vers les grilles d'évaluation : le squelette de la page, aux mêmes mesures.
export default function ChargementGrilles() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteGrilles />
    </main>
  );
}
