import { Video } from "lucide-react";
import { heure } from "@/components/eleve/format";
import { buttonVariants } from "@/components/ui/button";
import type { CreneauParcours } from "@/lib/qualiopi/parcours";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Salles de réunion du stagiaire pour un créneau : un bouton par salle, de 15 minutes avant le début à 30 minutes après la
// fin. Avant, sa salle et l'heure d'ouverture. Un <a> et pas un <Link> : la route peut noter une présence, elle ne se
// précharge jamais.
export function RejoindreCreneau({ creneau, principale = false, className }: { creneau: CreneauParcours; principale?: boolean; className?: string }) {
  const ouvertes = creneau.salles.filter((s) => s.rejoindre);
  if (ouvertes.length)
    return (
      <div className={cn("flex flex-wrap gap-x-3 gap-y-2", className)}>
        {ouvertes.map((s) => (
          <div key={s.id} className="grid max-w-full justify-items-start gap-1">
            <a
              href={s.rejoindre!}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: principale ? undefined : "sm" }), "max-w-full")}
            >
              <Video data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 truncate">
                {creneau.salles.length > 1 || s.formateur ? `Rejoindre ${typographie(s.libelle)}` : "Rejoindre la réunion"}
              </span>
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
            {s.formateur && !principale ? <span className="texte-meta text-ink-3">Avec {s.formateur}</span> : null}
          </div>
        ))}
      </div>
    );
  if (creneau.sansSalle && (creneau.etat === "a_venir" || creneau.etat === "a_signer"))
    return <p className={cn("texte-meta text-ink-3", className)}>Votre salle n’est pas encore attribuée</p>;
  if (creneau.etat !== "a_venir" || !creneau.salles.length) return null;
  return (
    <p className={cn("texte-meta text-ink-3", className)}>
      {creneau.salles.map((s) => typographie(s.libelle)).join(", ")}, {creneau.salles.length > 1 ? "ouvertes" : "ouverte"} dès{" "}
      <span className="donnee text-ink-2">{heure(creneau.ouvre)}</span>
    </p>
  );
}
