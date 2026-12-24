import { SqueletteGrille } from "@/components/admin/qualiopi/jury/squelettes-grilles";

// Pendant la navigation vers une grille : le squelette de l'éditeur, aux mêmes mesures.
export default function ChargementGrille() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteGrille />
    </main>
  );
}
