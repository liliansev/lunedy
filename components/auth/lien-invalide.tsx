import { Unlink2 } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

// Carte des pages de lien quand le lien ne mène plus nulle part (connexion, confirmation d'adresse, désabonnement).
// Une idée par bloc : l'en-tête dit la cause, la carte la règle (le fil coupé, sur voile d'erreur), le bouton l'action.
export function CarteLienInvalide({ regle, children }: { regle: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-6 p-6 sm:p-8">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <span className="grid size-[52px] place-items-center rounded-tuile bg-error-soft text-error">
          <Unlink2 className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="texte-meta text-pretty text-ink-2">{regle}</p>
      </div>
      {children}
    </Card>
  );
}
