import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Un groupe de réglages dans un onglet de « Mon compte » (2026-12-11, « Mon compte » en onglets) : titre et phrase
// au-dessus de la carte. Un onglet qui n'a qu'un sujet (Profil, Préférences) n'a pas de titre : l'onglet le dit. La
// phrase est facultative et tient sur une ligne au téléphone ; le détail est dans la carte.
export function Section({ id, titre, description, children }: { id: string; titre: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid scroll-mt-20 gap-3">
      <div className="grid gap-1">
        <h2 id={id} className="titre-section">
          {titre}
        </h2>
        {description ? <p className="texte-meta max-w-texte text-pretty text-ink-3">{description}</p> : null}
      </div>
      <Card className="gap-0 py-0">{children}</Card>
    </section>
  );
}

// En tête d'un onglet sans titre de section : son nom pour les lecteurs d'écran (la rangée d'onglets le montre), et une
// phrase d'une ligne au plus, facultative.
export function TeteOnglet({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="sr-only">{titre}</h2>
      {children ? <p className="texte-meta -mb-2 text-pretty text-ink-3">{children}</p> : null}
    </>
  );
}

// Une ligne de carte, séparée de la précédente par un filet.
export const LIGNE = "border-t border-line px-5 py-4 first:border-t-0";

// Contenu d'un onglet : une colonne, même espacement que les pages de l'espace élève.
export function CorpsOnglet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 content-start gap-carte", className)}>{children}</div>;
}

// Lien vers un espace de facturation, chez le prestataire de paiement : nouvel onglet, sans le nommer.
export function LienFacturation({ href, petit = false, children }: { href: string; petit?: boolean; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: petit ? "sm" : "default" })}>
      {children}
      <ExternalLink data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}
