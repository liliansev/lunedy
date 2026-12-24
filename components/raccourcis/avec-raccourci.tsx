"use client";

import { Fragment, type ReactElement, type ReactNode, useSyncExternalStore } from "react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type Combinaison, estMac, estSequence, touchesAffichees } from "@/lib/raccourcis";
import { cn } from "@/lib/utils";

const sansAbonnement = () => () => {};

// ⌘ et ⇧ sont minuscules dans la police mono : dessinés en Inter, un cran plus grands.
const police = (touche: string) => (/^[⌘⇧⌥]$/.test(touche) ? "font-sans text-[0.8125rem]" : "font-mono");

// ⌘ sur Mac et iPad, Ctrl ailleurs ; faux au rendu serveur (la plateforme n'y est pas connue).
function useMac() {
  return useSyncExternalStore(sansAbonnement, estMac, () => false);
}

// Pointeur fin qui survole (souris, pavé) : seul cas où une infobulle a un sens. Au doigt, le nom accessible et
// `aria-keyshortcuts` suffisent (une infobulle y resterait affichée après le toucher).
const POINTEUR_FIN = "(hover: hover) and (pointer: fine)";
function abonnerPointeur(prevenir: () => void) {
  const requete = window.matchMedia(POINTEUR_FIN);
  requete.addEventListener("change", prevenir);
  return () => requete.removeEventListener("change", prevenir);
}
export function usePointeurFin() {
  return useSyncExternalStore(
    abonnerPointeur,
    () => window.matchMedia(POINTEUR_FIN).matches,
    () => false,
  );
}

// Les touches d'un raccourci, dessinées une à une : « G puis A » pour une séquence. `liste` : grandes touches à filet
// de l'aide (même dessin que l'aide du lecteur) ; par défaut, les touches de l'infobulle (composant Kbd). Décoratives :
// le nom accessible passe par `aria-keyshortcuts` (AvecRaccourci) ou par le texte voisin (aide).
export function Touches({ touches, liste = false, className }: { touches: Combinaison; liste?: boolean; className?: string }) {
  const mac = useMac();
  return (
    <KbdGroup className={cn("gap-1", className)}>
      {touchesAffichees(touches, mac).map((etape, i) => (
        <Fragment key={`${i}:${etape.join("+")}`}>
          {i ? <span className={cn("font-sans text-xs", liste ? "text-ink-3" : "opacity-70")}>puis</span> : null}
          {etape.map((t) =>
            liste ? (
              <kbd
                key={t}
                className={cn(
                  "inline-grid h-6 min-w-6 place-items-center rounded-chip border border-line-strong bg-surface-2 px-1.5 text-xs text-ink",
                  police(t),
                )}
              >
                {t}
              </kbd>
            ) : (
              <Kbd key={t} className={police(t)}>
                {t}
              </Kbd>
            ),
          )}
        </Fragment>
      ))}
    </KbdGroup>
  );
}

// Infobulle d'un élément qui a un raccourci : son libellé et ses touches, au survol d'un pointeur fin et au focus
// clavier. L'enfant (bouton, lien, onglet) reçoit `aria-keyshortcuts` par le `shortcut` de l'infobulle (rien pour une
// séquence, qu'ARIA n'écrit pas) ; il garde son nom accessible, et doit transmettre ses props et sa ref. Le raccourci
// lui-même se déclare à part (useShortcut ou useRaccourci), une seule fois par page même si l'élément est rendu deux
// fois. Pour un déclencheur qui a sa prop `shortcut` (DialogTrigger, PopoverTrigger…), c'est elle qui lie la touche.
export function AvecRaccourci({
  libelle,
  touches,
  children,
  side = "top",
  align = "center",
}: {
  libelle: ReactNode;
  touches: Combinaison;
  children: ReactElement<Record<string, unknown>>;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}) {
  const fin = usePointeurFin();
  return (
    <Tooltip disabled={!fin} shortcut={estSequence(touches) ? undefined : touches}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} align={align} className="gap-2">
        <span>{libelle}</span>
        <Touches touches={touches} />
      </TooltipContent>
    </Tooltip>
  );
}
