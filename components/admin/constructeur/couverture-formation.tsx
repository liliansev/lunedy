import { Scene, SceneSurtitre, SceneTitre } from "@/components/scene";
import { cn } from "@/lib/utils";

// Couverture d'une formation sur la scène noire : le fil de nœuds de module en haut, plein en jaune quand le module a
// au moins une leçon publiée, le mot-titre en Inter 700 en bas, surtitre en mono. - "mini" : vignette de 112 px de la
// liste des formations et du constructeur (10 nœuds au plus puis « +n »). Le titre est écrit juste à côté : la vignette
// ne porte que le mot-titre court réglé (24 caractères au plus), jamais le titre entier qu'elle couperait ; - "apercu"
// : taille d'une carte élève, dans les réglages (fil des trois premiers modules, mot-titre et surtitre). Sans
// mot-titre, l'aperçu prend le titre de la formation. En sombre, la vignette porte un filet appuyé : sa scène (#16140f)
// se fondait dans la carte (#1a1916).
export type ModuleCouverture = { titre: string; publie: boolean };

const NOEUDS_MINI = 10;

export function CouvertureFormation({
  titre,
  motTitre,
  surtitre,
  modules,
  taille = "mini",
  className,
}: {
  titre: string;
  motTitre?: string | null;
  surtitre?: string | null;
  modules: ModuleCouverture[];
  taille?: "mini" | "apercu";
  className?: string;
}) {
  const mot = motTitre?.trim() || titre;

  if (taille === "mini") {
    const court = motTitre?.trim();
    const visibles = modules.slice(0, NOEUDS_MINI);
    const reste = modules.length - visibles.length;
    return (
      <Scene
        coins="tuile"
        filet
        className={cn("flex aspect-video w-28 flex-none flex-col justify-between gap-1 px-2 pt-2 pb-1.5 dark:ring-1 dark:ring-line-strong", className)}
        aria-hidden="true"
      >
        <span className="flex items-center">
          {visibles.map((m, i) => (
            <span key={i} className="flex min-w-0 flex-1 items-center last:flex-none">
              <i className={cn("size-1.5 flex-none rounded-[2px]", m.publie ? "bg-canvas-accent" : "border border-canvas-buffer bg-canvas-2")} />
              {i < visibles.length - 1 ? (
                <span className={cn("h-px min-w-0.5 flex-1", m.publie && visibles[i + 1].publie ? "bg-canvas-accent" : "bg-canvas-line")} />
              ) : null}
            </span>
          ))}
          {reste > 0 ? <span className="ml-1 font-mono text-[0.6875rem] leading-none text-on-canvas-2">+{reste}</span> : null}
        </span>
        {court ? (
          <p
            lang="fr"
            className="line-clamp-2 font-heading text-[0.8125rem] leading-[0.95] font-bold tracking-[-0.035em] text-on-canvas [overflow-wrap:break-word]"
          >
            {court}
          </p>
        ) : null}
      </Scene>
    );
  }

  // Fil de nœuds sans libellé, comme sur la carte de l'élève : des noms de module coupés à 120 px ne disaient rien.
  const etapes = modules.slice(0, 3);
  return (
    <Scene className={cn("flex aspect-video flex-col justify-between gap-2.5 px-4 py-3.5", className)}>
      <ol className="flex items-center" aria-hidden="true">
        {etapes.map((m, i) => (
          <li key={i} className="flex flex-1 items-center last:flex-none">
            <i className={cn("size-4 flex-none rounded-noeud", m.publie ? "bg-canvas-accent" : "border border-canvas-buffer bg-canvas-2")} />
            {i < etapes.length - 1 ? (
              <span className={cn("h-0.5 min-w-3 flex-1", m.publie && etapes[i + 1].publie ? "bg-canvas-accent" : "bg-canvas-line")} />
            ) : null}
          </li>
        ))}
      </ol>
      <div className="grid gap-1.5">
        <SceneTitre taille="couverture">{mot}</SceneTitre>
        {surtitre?.trim() ? <SceneSurtitre>{surtitre}</SceneSurtitre> : null}
      </div>
    </Scene>
  );
}
