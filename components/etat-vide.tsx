import type { LucideIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

// État vide : une seule forme sobre depuis le 2026-11-13 (la tuile d'icône de 52 px empilée au-dessus du titre faisait
// gabarit, relevée par le détecteur) : icône de 20 px en encre 3, sans tuile, titre 16 px 500 (voix Title), une phrase
// de 36 caractères au plus et sans point final, une action. `ton="erreur"` (page d'erreur) : icône en rouge d'erreur.
// `alignement="gauche"` : dans une page ou une colonne alignée à gauche (résultats de recherche, panneau de liste),
// icône, titre, phrase et action partent du bord gauche, sans marge latérale, sous le contenu qui précède ; une liste
// glissée dans `children` (pistes) reste alors alignée avec le reste. Même composition et mêmes marges dans les deux
// alignements. `principal` : l'état vide est toute la page (introuvable, erreur), son titre en devient le h1 ; il est
// focalisable (tabIndex -1, sans anneau) pour qu'un composant client y porte le focus au montage, par `titreRef` :
// `const titre = useRef<HTMLHeadingElement>(null); useEffect( => titre.current?.focus, [])`. Pas de recherche dans le
// document : elle pourrait trouver le titre d'une page masquée que Next garde en mémoire.
export function EtatVide({
  Icone,
  titre,
  children,
  action,
  principal = false,
  ton = "accent",
  alignement = "centre",
  className,
  titreRef,
}: {
  Icone: LucideIcon;
  titre: string;
  children: ReactNode;
  action?: ReactNode;
  principal?: boolean;
  ton?: "accent" | "erreur";
  alignement?: "centre" | "gauche";
  className?: string;
  titreRef?: Ref<HTMLHeadingElement>;
}) {
  const Titre = principal ? "h1" : "h2";
  return (
    <div className={cn("grid gap-2 py-10", alignement === "gauche" ? "justify-items-start text-left" : "justify-items-center px-4 text-center", className)}>
      <Icone className={cn("mb-1 size-5", ton === "erreur" ? "text-error" : "text-ink-3")} strokeWidth={1.75} aria-hidden="true" />
      <Titre ref={titreRef} tabIndex={principal ? -1 : undefined} className="titre-carte leading-tight text-ink outline-none">
        {titre}
      </Titre>
      <div className={cn("text-sm text-ink-2", alignement === "gauche" ? "max-w-texte" : "max-w-[36ch]")}>{children}</div>
      {action ? <div className={cn("mt-2 flex flex-wrap gap-2", alignement === "gauche" ? "justify-start" : "justify-center")}>{action}</div> : null}
    </div>
  );
}
