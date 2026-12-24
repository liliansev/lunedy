import { Mesure } from "@/components/eleve/mesure";
import type { GroupeFil, NatureFil } from "@/components/eleve/boutique/format-offre";
import { cn } from "@/lib/utils";

// Forme d'un nœud selon sa nature : carré pour un module, carré plus grand pour une formation d'un pack, rond pour un
// live, losange pour un livrable. Sur la scène, contour d'encre secondaire, fond de la scène : rien n'est commencé.
// `vide` : l'offre donne l'accès aux lives mais aucun n'est encore programmé (contour pointillé). `sur="page"` : posé sur
// une carte claire (parcours de la vitrine, carte en ligne du catalogue), contour d'encre 3.
export function FormeNoeud({
  nature,
  vide = false,
  petite = false,
  sur = "scene",
  className,
}: {
  nature: NatureFil;
  vide?: boolean;
  petite?: boolean;
  sur?: "scene" | "page";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block flex-none border-[1.5px] border-current",
        sur === "scene" ? "bg-canvas" : "bg-surface",
        sur === "scene" ? (vide ? "text-on-canvas-2/55" : "text-on-canvas-2/80") : vide ? "text-ink-4" : "text-ink-3",
        vide && "border-dashed",
        nature === "module" && (petite ? "size-2.5 rounded-[2.5px]" : "size-3 rounded-[3px]"),
        nature === "formation" && (petite ? "size-2.5 rounded-[2.5px]" : "size-3.5 rounded-[4px]"),
        nature === "live" && (petite ? "size-2.5 rounded-full" : "size-3 rounded-full"),
        nature === "livrable" && (petite ? "mx-px size-2 rotate-45 rounded-[1.5px]" : "mx-0.5 size-2.5 rotate-45 rounded-[2px]"),
        className,
      )}
    />
  );
}

// Nœuds montrés par nature, au plus : sur une carte de 300 px, onze nœuds gardent 20 px chacun ; l'en-tête en a la place
// de dix-huit. La légende dit toujours le total.
const PLAFONDS: Record<"carte" | "entete", Record<NatureFil, number>> = {
  carte: { module: 6, formation: 5, live: 3, livrable: 2 },
  entete: { module: 10, formation: 8, live: 5, livrable: 3 },
};

// Fil d'une offre (cartes du catalogue, en-tête de la vitrine) : les nœuds de chaque nature, reliés par un rail qui
// s'étire sur toute la largeur, puis la légende (forme, total). Décoratif : la légende dit tout en texte, et la carte
// ou l'en-tête le redisent. Un seul nœud ne se relie à rien : la légende suffit.
// `sur="page"` : posé sur un fond clair (bandeau d'une carte).
export function FilOffre({
  groupes,
  taille = "carte",
  sur = "scene",
  className,
}: {
  groupes: GroupeFil[];
  taille?: "carte" | "entete";
  sur?: "scene" | "page";
  className?: string;
}) {
  const page = sur === "page";
  if (!groupes.length) return null;
  const noeuds = groupes.flatMap((g) =>
    g.total
      ? Array.from({ length: Math.min(g.total, PLAFONDS[taille][g.nature]) }, () => ({ nature: g.nature, vide: false }))
      : [{ nature: g.nature, vide: true }],
  );
  const coupe = groupes.some((g) => g.total > PLAFONDS[taille][g.nature]);
  return (
    <div className={cn("grid min-w-0 gap-2.5", className)}>
      {noeuds.length > 1 ? (
        <ol aria-hidden="true" className="flex w-full items-center">
          {noeuds.map((noeud, i) => (
            <li key={i} className={cn("flex items-center", i ? "min-w-3 flex-1" : "flex-none")}>
              {i ? <span className={cn("h-[1.5px] min-w-1.5 flex-1", page ? "bg-control-line" : "bg-canvas-buffer")} /> : null}
              <FormeNoeud nature={noeud.nature} vide={noeud.vide} sur={sur} />
            </li>
          ))}
          {coupe ? (
            <li className="flex w-6 flex-none items-center">
              <span className={cn("h-[1.5px] flex-1 bg-linear-to-r to-transparent", page ? "from-control-line" : "from-canvas-buffer")} />
            </li>
          ) : null}
        </ol>
      ) : null}
      <ul className={cn("texte-meta flex flex-wrap items-center gap-x-4 gap-y-1", page ? "text-ink-2" : "text-on-canvas-2")}>
        {groupes.map((g) => (
          <li key={g.nature} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <FormeNoeud nature={g.nature} vide={!g.total} petite sur={sur} />
            <span>
              <Mesure texte={g.libelle} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
