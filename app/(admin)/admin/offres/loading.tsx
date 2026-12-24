import { SqueletteOffres } from "@/components/admin/offres/squelettes";

// Pendant la navigation vers la liste des offres : le squelette de la page, aux mêmes mesures.
export default function ChargementOffres() {
  return (
    <main className="grid mx-auto w-full max-w-page-tableau content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteOffres />
    </main>
  );
}
