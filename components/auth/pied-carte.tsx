import { type LucideIcon, Mail } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Pied d'une carte des pages publiques (connexion, lien, bienvenue, adresse, désabonnement, au revoir) et des cartes
// d'état (introuvable, erreur) : bande de papier gris sous un filet, une icône de 16 px en ardoise 3 (l'enveloppe par
// défaut : le pied parle presque toujours d'un e-mail ou du contact), puis le texte méta de 13 px en ardoise 2, aligné
// à gauche. C'est la place de l'aide de secours (« Rien reçu ? »), jamais d'une action principale.
// `Icone` : une icône Lucide (ArrowRightLeft pour les membres Circle, LifeBuoy pour l'aide, Hash pour une référence).
export function PiedCarte({ Icone = Mail, className, children }: { Icone?: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "texte-meta grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 border-t border-line bg-surface-2 px-6 py-4 text-left leading-[1.5] text-ink-2 sm:px-8",
        className,
      )}
    >
      <Icone className="mt-0.5 size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 text-pretty">{children}</div>
    </div>
  );
}
