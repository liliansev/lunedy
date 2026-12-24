import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

// Lien vers la vitrine de la boutique Creem (lib/creem.ts, vitrineCreem), depuis le 2026-12-19 le seul chemin d'achat
// d'une formule Creem : nouvel onglet, sans référent (Creem n'accepte qu'un site déclaré par boutique, et la plateforme
// ne l'est pas), flèche ↗ au bout comme les liens réglés de la barre latérale.
export function LienVitrine({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <ArrowUpRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}
