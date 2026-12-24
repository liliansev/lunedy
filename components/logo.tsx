"use client";

import Link from "next/link";
import { useMarque } from "@/components/marque";
import { cn } from "@/lib/utils";

// Signe de la marque (lib/marque.ts), 28 px : son logo (MARQUE_LOGO_URL, largeur libre) ou, sans logo, le monogramme,
// l'initiale du nom dans le carré d'accent (encre lisible calculée sur l'accent).
export function GlypheLogo({ className }: { className?: string }) {
  const marque = useMarque();
  if (marque.logo) {
    // Image de l'organisme, servie telle quelle (public/ ou https) : pas d'optimisation de next/image à configurer
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={marque.logo} alt="" aria-hidden="true" className={cn("h-7 w-auto max-w-[140px] flex-none object-contain", className)} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-7 flex-none place-items-center rounded-segment bg-jaune font-heading text-[1.1875rem] leading-none font-bold tracking-normal text-on-jaune ring-1 ring-ink/10 ring-inset",
        className,
      )}
    >
      {marque.initiale}
    </span>
  );
}

// Logo : signe et nom de la marque (Gabarito 700, 20 px). `href` : l'accueil de l'espace (« / » pour l'élève, « /admin »
// pour l'administration). `compact` : sous 520 px, le signe seul (barre haute) ; le nom reste lu par les lecteurs
// d'écran.
export function Logo({ className, avecMot = true, compact = false, href = "/" }: { className?: string; avecMot?: boolean; compact?: boolean; href?: string }) {
  const marque = useMarque();
  return (
    <Link
      href={href}
      className={cn(
        "relative cible-tactile inline-flex items-center gap-2.5 rounded-md font-heading text-[1.25rem] leading-none font-bold tracking-[-0.01em] whitespace-nowrap text-ink",
        className,
      )}
    >
      <GlypheLogo />
      <span className={cn(!avecMot && "sr-only", avecMot && compact && "max-[519px]:sr-only")}>{marque.nomCourt}</span>
    </Link>
  );
}
