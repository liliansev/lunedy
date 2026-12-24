"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/slider";
import { cn } from "@/lib/utils";

// Curseur (volume et frise du lecteur, réglages). Tons (`ton` sur la racine) :
// - defaut : rail creux de 5 px (encre claire à 14 % en sombre), remplissage en accent (noir en clair, jaune en sombre),
//   poignée de 16 px sur carte cernée du filet de contrôle, ombre posée ;
// - scene (lecteur, sur la scène) : rail en texte de scène à 16 %, lecture et halo de la poignée en accent de la scène
//   (encre en clair, jaune en sombre, 2026-11-13), poignée en texte de scène ; anneau de la scène.
// La zone de pression fait 24 px de haut (32 px au doigt) autour du rail ; la poignée grossit au survol, au glisser et au
// focus clavier. Focus : l'anneau de la règle de base, dessiné sur la poignée (c'est son <input type="range"> caché qui
// prend le focus), pointeurs fins seulement.
// Composition de UI SDK : <Slider value={…} onValueChange={…} onValueCommit={…}> <SliderControl> <SliderTrack>
// <SliderIndicator /> <SliderThumb aria-label="…" /> </SliderTrack> </SliderControl> </Slider>. La piste est la boîte
// positionnée : des repères à soi (chapitres, mémoire tampon) s'y posent en absolu, en pourcentage. Texte lu : `format`.

type Ton = "defaut" | "scene";

function Slider<V extends number | number[] = number | number[]>({
  className,
  ton = "defaut",
  locale = "fr-FR",
  ...props
}: Omit<React.ComponentProps<typeof Base.Slider<V>>, "className"> & { className?: string; ton?: Ton }) {
  return (
    <Base.Slider<V>
      data-ton={ton}
      locale={locale}
      className={cn("group/curseur grid gap-1.5 data-disabled:opacity-45 data-[ton=scene]:anneau-canevas", className)}
      {...props}
    />
  );
}

function SliderControl({ className, ...props }: Omit<React.ComponentProps<typeof Base.SliderControl>, "className"> & { className?: string }) {
  return (
    <Base.SliderControl
      className={cn(
        "relative flex h-6 w-full cursor-pointer touch-none items-center select-none pointer-coarse:h-8 data-disabled:cursor-default data-vertical:h-full data-vertical:w-6 data-vertical:flex-col data-vertical:justify-center pointer-coarse:data-vertical:w-8",
        className,
      )}
      {...props}
    />
  );
}

function SliderTrack({ className, ...props }: Omit<React.ComponentProps<typeof Base.SliderTrack>, "className"> & { className?: string }) {
  return (
    <Base.SliderTrack
      className={cn(
        "relative h-[5px] w-full rounded-full bg-sunken dark:bg-ink/20 data-vertical:h-full data-vertical:w-[5px] group-data-[ton=scene]/curseur:bg-on-canvas/16 dark:group-data-[ton=scene]/curseur:bg-on-canvas/16",
        className,
      )}
      {...props}
    />
  );
}

function SliderIndicator({ className, ...props }: Omit<React.ComponentProps<typeof Base.SliderIndicator>, "className"> & { className?: string }) {
  return (
    <Base.SliderIndicator
      className={cn("rounded-full bg-primary data-horizontal:h-full data-vertical:w-full group-data-[ton=scene]/curseur:bg-canvas-accent", className)}
      {...props}
    />
  );
}

function SliderThumb({ className, ...props }: Omit<React.ComponentProps<typeof Base.SliderThumb>, "className"> & { className?: string }) {
  return (
    <Base.SliderThumb
      className={cn(
        "size-4 rounded-full border border-control bg-surface shadow-pose transition-[scale] duration-150 ease-fil",
        "group-data-[ton=scene]/curseur:border-transparent group-data-[ton=scene]/curseur:bg-on-canvas group-data-[ton=scene]/curseur:shadow-[0_0_0_5px_color-mix(in_srgb,var(--canvas-accent)_35%,transparent)]",
        "group-hover/curseur:scale-115 data-dragging:scale-115 has-focus-visible:scale-115",
        "[@media(hover:hover)_and_(pointer:fine)]:has-focus-visible:outline-2 [@media(hover:hover)_and_(pointer:fine)]:has-focus-visible:outline-offset-2 [@media(hover:hover)_and_(pointer:fine)]:has-focus-visible:outline-(--anneau) [@media(hover:hover)_and_(pointer:fine)]:has-focus-visible:outline-solid",
        "group-data-[disabled]/curseur:scale-100",
        className,
      )}
      {...props}
    />
  );
}

// Valeur formatée (mono, chiffres tabulaires), une plage jointe d'un tiret demi-cadratin.
function SliderValue({ className, ...props }: Omit<React.ComponentProps<typeof Base.SliderValue>, "className"> & { className?: string }) {
  return <Base.SliderValue className={cn("text-xs text-ink-2 tabular-nums group-data-[ton=scene]/curseur:text-on-canvas-2", className)} {...props} />;
}

export { Slider, SliderControl, SliderTrack, SliderIndicator, SliderThumb, SliderValue };
