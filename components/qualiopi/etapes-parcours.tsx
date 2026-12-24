import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { actionEtape, detailEtape, TITRES_ETAPE } from "@/components/qualiopi/textes-parcours";
import { buttonVariants } from "@/components/ui/button";
import type { ParcoursInscription } from "@/lib/qualiopi/parcours";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Bouton de la prochaine étape, ou ce qui reste à attendre. `principale` : l'action principale de l'écran, en jaune
export function ProchaineEtape({ parcours, principale = false, className }: { parcours: ParcoursInscription; principale?: boolean; className?: string }) {
  const { prochaine } = parcours;
  if (prochaine?.href)
    return (
      <Link href={prochaine.href} className={cn(buttonVariants({ variant: principale ? "jaune" : "outline" }), className)}>
        {actionEtape(prochaine)}
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    );
  const attente = parcours.etapes.find((e) => e.etat === "fermee" && e.cle !== "documents");
  return (
    <p className={cn("texte-meta text-ink-3", className)}>
      {parcours.statut === "TERMINEE" || parcours.statut === "ABANDON" || !attente
        ? "Rien à faire pour l’instant"
        : `Prochaine étape${FINE}: ${TITRES_ETAPE[attente.cle].toLowerCase()}, ${detailEtape(attente, parcours.statut).toLowerCase()}`}
    </p>
  );
}
