import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cardVariants } from "@/components/ui/card";
import { type Matiere, styleMatiere } from "@/lib/matiere";
import { cn } from "@/lib/utils";

// Listes de l'espace élève : une carte, une ligne par entrée séparée par un filet, toujours le même gabarit : un visuel
// à gauche (pastille de formation, icône), le titre et une seconde ligne facultative, puis ce qui se tient à droite
// (avancée, date, actions). Accueil (Mes formations, Depuis votre dernière visite), Mon compte (Accès, Attestations).

// `entete` : ce qui coiffe la liste dans la même carte (une formation, puis ce qui en dépend), séparé des
// lignes par le même filet.
export function Liste({
  children,
  entete,
  className,
  ...props
}: {
  children: ReactNode;
  entete?: ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  if (!entete)
    return (
      <ul {...props} className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden", className)}>
        {children}
      </ul>
    );
  return (
    <div className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden", className)}>
      {entete}
      <ul {...props} className="grid divide-y divide-line">
        {children}
      </ul>
    </div>
  );
}

export const GABARIT = "grid min-h-15 items-center gap-x-4 gap-y-2 px-5 py-3";

export function Texte({ titre, sous, eteinte }: { titre: ReactNode; sous?: ReactNode; eteinte?: boolean }) {
  return (
    <span className="grid min-w-0 gap-0.5">
      <span className={cn("titre-carte line-clamp-2 text-pretty", eteinte ? "text-ink-2" : "text-ink")}>{titre}</span>
      {sous ? <span className="texte-meta min-w-0 text-pretty text-ink-3">{sous}</span> : null}
    </span>
  );
}

// Ligne qui mène quelque part : toute la ligne est le lien (chevron au bout, qui glisse au survol). `externe` : un autre
// site, ouvert dans un nouvel onglet sans référent, flèche ↗ au bout (comme les liens réglés de la barre latérale).
export function LigneLien({
  href,
  visuel,
  titre,
  sous,
  droite,
  eteinte = false,
  nom,
  externe = false,
}: {
  href: string;
  visuel?: ReactNode;
  titre: ReactNode;
  sous?: ReactNode;
  droite?: ReactNode;
  eteinte?: boolean;
  nom?: string;
  externe?: boolean;
}) {
  const classe = cn(
    GABARIT,
    "group anneau-dedans transition-colors duration-150 hover:bg-hover",
    visuel ? "grid-cols-[auto_minmax(0,1fr)_auto_auto]" : "grid-cols-[minmax(0,1fr)_auto_auto]",
  );
  const contenu = (
    <>
      {visuel}
      <Texte titre={titre} sous={sous} eteinte={eteinte} />
      {droite ?? <span />}
      {externe ? (
        <ArrowUpRight className="size-4 text-ink-3 transition-colors duration-200 group-hover:text-ink" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <ChevronRight
          className="size-4 text-ink-3 transition-[translate,color] duration-200 ease-fil group-hover:translate-x-[3px] group-hover:text-ink"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      )}
    </>
  );
  return (
    <li>
      {externe ? (
        <a href={href} target="_blank" rel="noopener noreferrer" aria-label={nom ? `${nom} (nouvel onglet)` : undefined} className={classe}>
          {contenu}
          {nom ? null : <span className="sr-only"> (nouvel onglet)</span>}
        </a>
      ) : (
        <Link href={href} aria-label={nom} className={classe}>
          {contenu}
        </Link>
      )}
    </li>
  );
}

// Ligne qui porte ses propres actions (boutons à droite, dessous au téléphone).
export function LigneActions({
  visuel,
  titre,
  sous,
  actions,
  className,
}: {
  visuel?: ReactNode;
  titre: ReactNode;
  sous?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <li
      className={cn(
        GABARIT,
        visuel ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]",
        actions && (visuel ? "@min-[620px]:grid-cols-[auto_minmax(0,1fr)_auto]" : "@min-[620px]:grid-cols-[minmax(0,1fr)_auto]"),
        className,
      )}
    >
      {visuel}
      <Texte titre={titre} sous={sous} />
      {actions ? (
        <span className={cn("flex flex-wrap gap-2 @min-[620px]:col-start-auto @min-[620px]:justify-end", visuel ? "col-start-2" : "col-start-1")}>
          {actions}
        </span>
      ) : null}
    </li>
  );
}

// Visuel d'une ligne sans formation : une icône de 18 px sur une tuile de 36 px (même place que la pastille).
export function TuileIcone({ children, matiere, className }: { children: ReactNode; matiere?: Matiere; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={matiere ? styleMatiere(matiere) : undefined}
      className={cn(
        "grid size-9 flex-none place-items-center rounded-tuile [&_svg]:size-[18px]",
        matiere ? "bg-(--matiere) text-encre-matiere" : "bg-sunken text-ink-2",
        className,
      )}
    >
      {children}
    </span>
  );
}
