"use client";

import type { ReactNode } from "react";
import { GlypheLogo, Logo } from "@/components/logo";
import { useMarque } from "@/components/marque";
import { PiedLegal } from "@/components/mentions-legales";
import { cn } from "@/lib/utils";

// Cadre des pages publiques (connexion et ses pages sœurs, page introuvable hors espace, erreur racine) : l'aplat
// de la marque en fond (fond-accueil), ou le papier de l'app pour un long texte (`fond="papier"`), le logo en haut à gauche, une colonne de 460 px, le pied légal en bas. La
// colonne est ancrée en haut, sous une marge fluide (deux fois la marge de page : 36 px au téléphone, 80 px sur
// ordinateur) : quand un message apparaît ou que la vue change, le titre et le champ ne bougent pas. Logo : sans
// session, l'accueil de l'application renverrait à la connexion ; il mène donc au site de la marque, sauf quand
// `accueil` est donné (page introuvable, erreur : l'accueil de l'espace, qui a un sens connecté) ou que la marque n'a
// pas de site (l'accueil de l'application). `sansAide` : la carte donne déjà le contact, le pied légal ne le redit pas.
export function CadrePublic({
  accueil,
  sansAide,
  fond = "accueil",
  className,
  children,
}: {
  accueil?: string;
  sansAide?: boolean;
  fond?: "accueil" | "papier";
  className?: string;
  children: ReactNode;
}) {
  const marque = useMarque();
  return (
    <main
      className={cn(
        "grid min-h-dvh grid-rows-[auto_1fr_auto] gap-y-6 px-4 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-8",
        fond === "accueil" ? "page-accueil bg-fond-accueil" : "bg-canvas",
      )}
    >
      <header>
        {accueil || !marque.site ? (
          <Logo href={accueil ?? "/"} />
        ) : (
          <a
            href={marque.site.url}
            aria-label={`${marque.nomCourt}, aller sur ${marque.site.hote}`}
            className="relative cible-tactile inline-flex items-center gap-2.5 rounded-md font-heading text-[1.25rem] leading-none font-bold tracking-[-0.01em] whitespace-nowrap text-ink"
          >
            <GlypheLogo />
            <span>{marque.nomCourt}</span>
          </a>
        )}
      </header>
      <div className="grid content-start justify-items-center pt-[calc(var(--spacing-page)*2)] pb-4">
        <div className={cn("grid w-full max-w-[460px] gap-7", className)}>{children}</div>
      </div>
      <PiedLegal sansAide={sansAide} />
    </main>
  );
}
