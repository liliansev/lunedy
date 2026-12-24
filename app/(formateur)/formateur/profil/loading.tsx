import { SqueletteMonProfil } from "@/components/formateur/squelettes";

// Pendant la navigation vers « Mon profil » : le squelette de la page, aux mêmes mesures.
export default function ChargementMonProfil() {
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-5 px-4 py-contenu sm:px-5">
      <SqueletteMonProfil />
    </main>
  );
}
