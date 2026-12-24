"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { PiedCarte } from "@/components/auth/pied-carte";
import { LienContact, SiContact } from "@/components/contact";
import { Scene } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FINE } from "@/lib/typographie";

// Retour vers « / », que la navigation de l'élève appelle « Accueil » (arbitrages.md, NOUVEAU-A-H-4).
export const RETOUR_ACCUEIL = { href: "/", libelle: "Retour à l’accueil" };

// Fil de nœuds sur la scène : nœuds faits en jaune plein, rails de scène, nœuds à venir sur la pastille de scène,
// certificat en cercle pointillé. - "coupe" (page introuvable) : le fil jaune s'arrête net, un vide, puis le fil ne
// reprend qu'en pointillé éteint : l'adresse ne mène plus nulle part ; - "arret" (erreur) : le fil arrive au nœud
// courant, cerclé de jaune avec un point d'exclamation : l'affichage s'est arrêté là. Décoratif : le titre dit tout.
function FilScene({ variante }: { variante: "coupe" | "arret" }) {
  const avenir = "fill-canvas-2 stroke-canvas-buffer";
  return (
    <svg viewBox="0 0 300 24" fill="none" className="w-full max-w-[300px] overflow-visible" aria-hidden="true" focusable="false">
      {variante === "coupe" ? (
        <>
          <path d="M10 12H126" className="stroke-canvas-accent" strokeWidth="2" strokeLinecap="round" />
          <path d="M162 12H290" className="stroke-canvas-buffer" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" />
          <rect x="2" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="44" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="86" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="190" y="4" width="16" height="16" rx="5" className={avenir} strokeWidth="1.5" />
          <rect x="234" y="4" width="16" height="16" rx="5" className={avenir} strokeWidth="1.5" />
        </>
      ) : (
        <>
          <path d="M10 12H290" className="stroke-canvas-line" strokeWidth="2" />
          <path d="M10 12H124" className="stroke-canvas-accent" strokeWidth="2" />
          <rect x="2" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="44" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="86" y="4" width="16" height="16" rx="5" className="fill-canvas-accent" />
          <rect x="128" y="1" width="22" height="22" rx="7" className="fill-canvas stroke-canvas-accent" strokeWidth="2" />
          <path d="M139 6.5V13.5" className="stroke-canvas-accent" strokeWidth="2.25" strokeLinecap="round" />
          <circle cx="139" cy="17.5" r="1.4" className="fill-canvas-accent" />
          <rect x="190" y="4" width="16" height="16" rx="5" className={avenir} strokeWidth="1.5" />
          <rect x="234" y="4" width="16" height="16" rx="5" className={avenir} strokeWidth="1.5" />
        </>
      )}
      <circle cx="282" cy="12" r="8" className={avenir} strokeWidth="1.5" strokeDasharray="3 3" />
    </svg>
  );
}

// Carte d'un état qui occupe toute la page (introuvable, erreur), dans la direction C : bandeau de scène avec son fil
// de nœuds, titre de page (h1 focalisable, sans anneau), une phrase d'une ligne (40 caractères environ), les actions,
// puis l'aide dans le pied commun des
// cartes publiques (components/auth/pied-carte.tsx : papier gris, icône, texte à gauche). Le focus va au titre au
// montage (navigation côté client, lecteurs d'écran), par une référence : une recherche dans le document pourrait
// trouver le titre d'une page masquée que Next garde en mémoire. En sombre, la scène touche une carte presque aussi
// noire qu'elle : un filet de scène et sa lueur la détachent.
export function CarteEtat({
  variante,
  titre,
  children,
  actions,
  aide,
  iconeAide,
  aideContact = false,
}: {
  variante: "coupe" | "arret";
  titre: string;
  children: ReactNode;
  actions: ReactNode;
  aide?: ReactNode;
  // Icône du pied (l'enveloppe par défaut) ; seulement depuis un composant client (une fonction ne passe pas du serveur)
  iconeAide?: LucideIcon;
  // L'aide dit à qui écrire : le pied disparaît tant qu'aucune adresse de contact n'est réglée
  aideContact?: boolean;
}) {
  const titreRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titreRef.current?.focus();
  }, []);

  return (
    <Card className="w-full max-w-[460px] gap-0 py-0">
      <Scene coins="aucun" className="grid h-28 place-items-center px-8 dark:border-b dark:border-canvas-line" lueur>
        <FilScene variante={variante} />
      </Scene>
      <div className="grid justify-items-center gap-3 px-6 pt-7 pb-8 text-center sm:px-8">
        <h1 ref={titreRef} tabIndex={-1} className="titre-page text-balance outline-none">
          {titre}
        </h1>
        <div className="max-w-[40ch] text-pretty text-ink-2">{children}</div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
      {aide ? (
        aideContact ? (
          <SiContact>
            <PiedCarte Icone={iconeAide}>{aide}</PiedCarte>
          </SiContact>
        ) : (
          <PiedCarte Icone={iconeAide}>{aide}</PiedCarte>
        )
      ) : null}
    </Card>
  );
}

// Page introuvable : le fil coupé dit qu'une adresse ne mène plus nulle part. Tout se règle par props pour une page
// introuvable qui dit ce qui manque (« Cette offre n'est plus proposée », « Cet élève n'existe plus ») : `titre`, `texte`
// (la phrase sous le titre), `actions` (boutons ou liens ; le premier en principal) et `aide` (pied de la carte).
// Par défaut, celle de l'espace élève, rendue avec la navigation : retour à l'accueil (pas de lien vers les lives,
// que tous les élèves n'ont pas, 2026-12-05) et une aide pour l'accès terminé (un favori vers une formation dont l'accès a pris
// fin mène aussi ici). CarteIntrouvable : la carte seule (pages publiques, dans CadrePublic) ; PageIntrouvable : la
// carte centrée dans la zone de contenu d'un espace.
export type ProprietesIntrouvable = {
  titre?: string;
  texte?: ReactNode;
  actions?: ReactNode;
  aide?: ReactNode;
  aideContact?: boolean;
};

export function CarteIntrouvable({ titre = "Page introuvable", texte = "Cette page n’existe pas ou plus", actions, aide, aideContact }: ProprietesIntrouvable) {
  return (
    <CarteEtat
      variante="coupe"
      titre={titre}
      actions={
        actions ?? (
          <Link href={RETOUR_ACCUEIL.href} className={buttonVariants()}>
            <ArrowLeft strokeWidth={1.75} aria-hidden="true" />
            {RETOUR_ACCUEIL.libelle}
          </Link>
        )
      }
      aideContact={aideContact ?? !aide}
      aide={
        aide ?? (
          <>
            {/* Le vocabulaire des accès de l'élève (components/eleve/etat-acces.ts) : terminé, ou retiré (2026-11-13) */}
            Accès terminé ou retiré{FINE}? Écrivez à <LienContact className="lien" />.
          </>
        )
      }
    >
      {texte}
    </CarteEtat>
  );
}

export function PageIntrouvable(proprietes: ProprietesIntrouvable) {
  return (
    <div className="grid place-items-center px-4 py-page">
      <CarteIntrouvable {...proprietes} />
    </div>
  );
}
