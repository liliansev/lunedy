import { SquelettePassage } from "@/components/admin/qualiopi/jury/vue-passage";

// Pendant la navigation vers un passage : le squelette de la page, aux mêmes mesures.
export default function ChargementPassage() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SquelettePassage />
    </main>
  );
}
