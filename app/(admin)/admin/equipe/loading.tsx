import { SqueletteEquipe } from "@/components/admin/equipe/squelette";

// Pendant la navigation vers l'équipe : le squelette de la page, aux mêmes mesures.
export default function ChargementEquipe() {
  return (
    <main className="mx-auto w-full max-w-page-fiche px-4 py-contenu sm:px-5">
      {/* Colonne étroite ancrée à gauche du cadre des listes (Élèves, Offres) : le titre ne saute plus de 152 px d'une
          entrée de la barre à l'autre (repasse du 2026-12-05). */}
      <div className="grid max-w-page-formulaire content-start gap-5">
        <SqueletteEquipe />
      </div>
    </main>
  );
}
