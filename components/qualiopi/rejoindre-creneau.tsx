import { Video } from "lucide-react";
import { heure } from "@/components/eleve/format";
import { buttonVariants } from "@/components/ui/button";
import type { CreneauParcours } from "@/lib/qualiopi/parcours";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Salles de réunion du stagiaire pour un créneau : un bouton par salle, ouvert 15 minutes avant le début. Avant, `annonce`
// dit à quelle heure. Un <a> et pas un <Link> : la route peut noter une présence, elle ne se précharge jamais.
export function RejoindreCreneau({ creneau, annonce = false, className }: { creneau: CreneauParcours; annonce?: boolean; className?: string }) {
  const ouvertes = creneau.salles.filter((s) => s.rejoindre);
  if (ouvertes.length)
    return (
      <div className={cn("flex flex-wrap gap-2", className)}>
        {ouvertes.map((s) => (
          <a
            key={s.id}
            href={s.rejoindre!}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-auto min-h-8 max-w-full py-1.5 whitespace-normal")}
          >
            <Video data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            {creneau.salles.length > 1 || s.formateur ? `Rejoindre ${typographie(s.libelle)}${s.formateur ? `, ${s.formateur}` : ""}` : "Rejoindre la réunion"}
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        ))}
      </div>
    );
  if (!annonce || !creneau.reunionOuvre || !creneau.salles.length) return null;
  return (
    <p className={cn("texte-meta text-ink-3", className)}>
      {creneau.salles.length > 1 ? "Réunions ouvertes" : "Réunion ouverte"} dès <span className="donnee text-ink-2">{heure(creneau.reunionOuvre)}</span>
    </p>
  );
}
