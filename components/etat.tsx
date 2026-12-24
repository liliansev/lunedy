import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// État : point de 7 px puis un mot, jamais la couleur seule, et un détail facultatif en encre 3 (date, durée). 13 px,
// sur une ligne. Tons : succes (actif, prêt), attention (bientôt fini, à corriger), erreur (échec), neutre (terminé,
// archivé), creux (pas commencé, en attente : cercle vide), direct (live en cours : corail et onde de 1,6 s). Usage :
// <Etat ton="succes" detail="depuis le 3 oct.">Actif</Etat>
const POINT = {
  succes: "bg-success",
  attention: "bg-warn",
  erreur: "bg-error",
  neutre: "bg-ink-3",
  creux: "border-[1.5px] border-ink-3 bg-transparent",
  direct: "",
} as const;

export type TonEtat = keyof typeof POINT;

// `multiligne` : dans une colonne étroite (carte Accès de la fiche élève), le mot et son détail se suivent dans la même
// phrase, séparés d'un point médian, et passent à la ligne sous le texte, jamais sous le point.
export function Etat({
  ton,
  children,
  detail,
  multiligne = false,
  className,
}: {
  ton: TonEtat;
  children: ReactNode;
  detail?: ReactNode;
  multiligne?: boolean;
  className?: string;
}) {
  const point =
    ton === "direct" ? (
      <span className="point-onde" aria-hidden="true" />
    ) : (
      <i className={cn("size-[7px] flex-none rounded-full", POINT[ton])} aria-hidden="true" />
    );
  if (multiligne) {
    return (
      <span className={cn("texte-meta grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 text-ink", className)}>
        {point}
        <span className="min-w-0 text-pretty">
          {children}
          {detail ? <small className="texte-meta text-ink-3"> · {detail}</small> : null}
        </span>
      </span>
    );
  }
  return (
    <span className={cn("texte-meta inline-flex min-w-0 items-center gap-2 whitespace-nowrap text-ink", className)}>
      {/* Point et mot d'un seul tenant : quand l'état se replie, seul le détail passe à la ligne */}
      <span className="inline-flex min-w-0 items-center gap-2">
        {point}
        <span className="min-w-0 self-baseline truncate">{children}</span>
      </span>
      {detail ? <small className="texte-meta text-ink-3">{detail}</small> : null}
    </span>
  );
}
