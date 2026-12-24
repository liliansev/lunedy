import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { buttonVariants } from "@/components/ui/button";
import type { ParcoursInscription } from "@/lib/qualiopi/parcours";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// En-tête d'une page d'étape du parcours (accueil, questionnaire, émargement) : retour vers « Mon parcours », puis le
// titre de l'étape, son chapô éventuel, et la formation en méta (la session est sur « Mon parcours » ; formation et
// session ensemble passaient sur deux lignes à 393 px).
export function EnteteEtape({ parcours, titre, chapo }: { parcours: ParcoursInscription; titre: ReactNode; chapo?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-3">
      <Link href="/parcours" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3")}>
        <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Mon parcours
      </Link>
      <EntetePageEleve className="w-full" titre={titre} chapo={chapo} meta={typographie(parcours.formation.titre)} />
    </div>
  );
}
