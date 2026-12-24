import { SqueletteListeSessions } from "@/components/admin/qualiopi/sessions/squelettes";

// Pendant la navigation vers la liste des sessions : le squelette de la page, aux mêmes mesures.
export default function ChargementSessions() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteListeSessions />
    </main>
  );
}
