"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/avatar";
import { cn } from "@/lib/utils";

// Avatar : initiales sur voile jaune, encre, pour tout le monde (élève comme équipe : l'équipe se distingue par sa chip
// « Équipe »). Tailles (`size`) : xs 24, sm 28 (commentaires), défaut 32, lg 48 ; initiales en 12 px (voix Caption)
// jusqu'en xs, 16 px en lg : plus de 11 px hors de l'échelle (2026-11-13). Les initiales restent tant que l'image
// charge, et si elle échoue ; le nom de la personne doit se lire à côté ou dans l'alt de l'image.
type Taille = "default" | "xs" | "sm" | "lg";

function Avatar({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof Base.Avatar>, "className"> & { className?: string; size?: Taille }) {
  return (
    <Base.Avatar
      data-size={size}
      className={cn(
        "group/avatar relative flex size-8 shrink-0 overflow-hidden rounded-full select-none data-[size=lg]:size-12 data-[size=sm]:size-7 data-[size=xs]:size-6",
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({ className, ...props }: Omit<React.ComponentProps<typeof Base.AvatarImage>, "className"> & { className?: string }) {
  return <Base.AvatarImage className={cn("aspect-square size-full rounded-full object-cover", className)} {...props} />;
}

function AvatarFallback({ className, ...props }: Omit<React.ComponentProps<typeof Base.AvatarFallback>, "className"> & { className?: string }) {
  return (
    <Base.AvatarFallback
      className={cn(
        "flex size-full items-center justify-center rounded-full bg-sunken text-xs font-bold text-ink group-data-[size=lg]/avatar:text-base",
        className,
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarImage, AvatarFallback };
