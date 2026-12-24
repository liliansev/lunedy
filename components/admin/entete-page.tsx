import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/admin/controles";
import { formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export { MenuEntete } from "@/components/admin/menu-entete";

// En-tête d'une page d'administration : grand titre en Inter 600 (titre-page, rendu dense par le layout admin), puis
// sur la même ligne de base le total en mono 500 suivi de son unité (« 434 au total ») ; une phrase de contexte
// facultative dessous ; à droite, l'action principale puis le menu « … » des actions secondaires. Au téléphone
// (conteneur de moins de 560 px), l'en-tête est compact : l'action principale (BoutonEntete) devient un bouton icône de
// 36 px (zone tactile de 44) sur la ligne du titre, à côté du menu « … » ; le titre et le total restent à gauche. Une action qui n'est pas
// un BoutonEntete garde sa taille et passe sous le titre si la place manque. Total : il n'apparaît pas quand la liste
// est vide (l'état vide le dit), ni quand les filtres d'état comptent déjà (`filtres` donné : le contrôle segmenté
// porte « Tous 435 ») ; `totalAvecFiltres` le garde quand il dit autre chose que les filtres (« ont reçu le groupe «
// Lab » »). Filtres d'état (contrôle segmenté) : règle unique, sous l'en-tête, à gauche, collés à la liste qui suit.
// Jamais en `action`.
export function EntetePage({
  titre,
  total,
  unite = "au total",
  totalAvecFiltres = false,
  description,
  action,
  menu,
  filtres,
  dansOnglet = false,
  className,
}: {
  titre: ReactNode;
  total?: number;
  unite?: ReactNode;
  // Garder le total à côté des filtres d'état
  totalAvecFiltres?: boolean;
  description?: ReactNode;
  // Action principale, de préférence un BoutonEntete (compact au téléphone)
  action?: ReactNode;
  // Actions secondaires : un MenuEntete
  menu?: ReactNode;
  // Filtres d'état de la liste (contrôle segmenté), posés sous l'en-tête
  filtres?: ReactNode;
  // Page qui est l'onglet d'une section (lib/sections-admin.ts) : au téléphone, l'onglet ouvert dit déjà son titre, qui
  // ne reste que pour les lecteurs d'écran
  dansOnglet?: boolean;
  className?: string;
}) {
  const montrerTotal = total !== undefined && total > 0 && (!filtres || totalAvecFiltres);
  const actions = action || menu;
  // Le titre s'efface s'il laisse une ligne utile, ou une rangée vide ; un bouton seul à droite garde son titre
  const titreCache = dansOnglet && (montrerTotal || Boolean(description) || !actions);
  const rangeeVide = titreCache && !montrerTotal && !description;
  return (
    <header className={cn("grid gap-y-5 max-sm:gap-y-3", className)}>
      <div
        className={cn(
          "flex flex-wrap justify-between gap-x-4 gap-y-3",
          description ? "items-end @max-[560px]:items-start" : "items-start",
          rangeeVide && "@max-[560px]:sr-only",
        )}
      >
        {/* Colonne bornée (minmax(0,1fr)) : une description longue se coupe au lieu d'élargir le bloc sous les boutons */}
        <div className="grid min-w-0 flex-[1_1_12rem] grid-cols-[minmax(0,1fr)] gap-1">
          {/* Au téléphone, la ligne du titre a la hauteur du bouton icône (36 px, zone tactile de 44) : titre et bouton sont centrés l'un sur l'autre */}
          <div
            className={cn(
              "flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 @max-[560px]:content-center",
              (!titreCache || montrerTotal) && "@max-[560px]:min-h-9",
            )}
          >
            <h1 className={cn("titre-page min-w-0 break-words", titreCache && "@max-[560px]:sr-only")}>{titre}</h1>
            {montrerTotal ? (
              <p className="text-sm text-ink-3">
                <span className="donnee text-sm text-ink-2">{formaterNombre(total)}</span> {unite}
              </p>
            ) : null}
          </div>
          {description ? <div className="max-w-texte text-sm text-pretty text-ink-3">{description}</div> : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {action}
            {menu}
          </div>
        ) : null}
      </div>
      {filtres ? <div className="-mb-1.5 flex min-w-0 flex-wrap items-center gap-2">{filtres}</div> : null}
    </header>
  );
}

// Action principale d'un en-tête : bouton noir avec son icône et son libellé ; au téléphone (conteneur de moins de
// 560 px), bouton icône de 36 px (zone tactile de 44), le libellé gardé pour les lecteurs d'écran. Mêmes props que Button (onClick,
// variant…) ; dans un déclencheur de fenêtre, en `render` : <DialogTrigger render={<BoutonEntete icone={…} />}>Libellé</DialogTrigger>.
export function BoutonEntete({
  icone,
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "className"> & { icone: ReactNode; className?: string }) {
  return (
    <Button className={cn("@max-[560px]:size-9 @max-[560px]:gap-0 @max-[560px]:px-0", className)} {...props}>
      {icone}
      <span className="@max-[560px]:sr-only">{children}</span>
    </Button>
  );
}
