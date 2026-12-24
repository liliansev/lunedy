"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useRef } from "react";
import { Accueil, Calendrier, Menu, Sceau } from "@/components/icones";
import { OuvrirRecherche } from "@/components/eleve/recherche/ouvrir-recherche";
import { TiroirNavigation } from "@/components/tiroir-navigation";
import { useEcarterToasts } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

// Un onglet : toute la colonne se touche (56 px de haut), icône de 22 px et libellé dessous (Caption, 12 px 500), encre 3
// au repos ; l'onglet courant en encre, libellé en 600 et icône en accent (2026-12-10). Menu s'allume de même sur une page
// qu'aucun autre onglet ne couvre (formation, Mes documents, catalogue… : il y mène), par la marque <IciParMenu>.
// Retour au toucher : le voile de survol, sans délai.
const ONGLET =
  "anneau-dedans flex min-h-11 flex-1 flex-col items-center justify-center text-ink-3 transition-colors duration-150 ease-fil active:bg-hover active:text-ink active:duration-0 pointer-fine:hover:text-ink-2 aria-[current=page]:text-ink aria-[current=page]:[&_svg]:text-marque-texte has-data-ici:text-ink has-data-ici:[&_svg]:text-marque-texte has-data-ici:[&_.legende]:font-semibold data-open:text-ink [&_svg]:size-[22px] [&_svg]:shrink-0";

// Pages des autres onglets : Accueil, Parcours, Lives, Rechercher. Un stagiaire inscrit a toujours l'onglet Parcours.
const COUVERTES = ["/evenements", "/recherche", "/parcours"];

// Marque vide posée dans l'onglet Menu quand la page courante n'est couverte par aucun autre onglet. Sous sa propre
// limite : usePathname suspend au pré-rendu d'une adresse à paramètre, et le tiroir ne doit pas se refaire pour autant.
function IciParMenu() {
  const chemin = usePathname();
  const couverte = chemin === "/" || COUVERTES.some((c) => chemin === c || chemin.startsWith(`${c}/`));
  return couverte ? null : <span data-ici="" hidden />;
}

// Même marque dans l'onglet Rechercher sur la page /recherche : l'onglet ouvre la palette, ce n'est pas un lien, et il
// restait éteint sur sa propre page (aucun onglet allumé, 2026-12-16).
function IciRecherche() {
  const chemin = usePathname();
  return chemin === "/recherche" ? <span data-ici="" hidden /> : null;
}

// Icône, libellé et, pour Lives, la pastille « en direct » au coin haut droit de l'icône. La pastille vient après le
// libellé dans le document : le nom lu est « Lives, un live est en cours ».
function Contenu({ icone, libelle, pastille }: { icone: ReactNode; libelle: string; pastille?: ReactNode }) {
  return (
    <span className="relative grid justify-items-center gap-1">
      {icone}
      <span className="legende group-aria-[current=page]/onglet:font-semibold">{libelle}</span>
      {/* Détourée du fond de la barre, comme une pastille d'iOS, pour se détacher de l'icône pleine. */}
      {pastille ? <span className="absolute -top-0.5 left-1/2 ml-[7px] flex [&_.point-onde]:ring-2 [&_.point-onde]:ring-barre">{pastille}</span> : null}
    </span>
  );
}

type ProprietesLien = { href: string; libelle: string; icone: ReactNode; exact?: boolean; pastille?: ReactNode };

function LienOnglet({ href, libelle, icone, pastille, actif }: Omit<ProprietesLien, "exact"> & { actif: boolean }) {
  return (
    <Link href={href} aria-current={actif ? "page" : undefined} className={cn("group/onglet", ONGLET)}>
      <Contenu icone={icone} libelle={libelle} pastille={pastille} />
    </Link>
  );
}

// La page courante se lit dans l'adresse : Accueil sur « / » seulement, Lives sur /evenements et ses sous-pages.
function LienOngletActif({ exact, ...lien }: ProprietesLien) {
  const chemin = usePathname();
  const actif = exact ? chemin === lien.href : chemin === lien.href || chemin.startsWith(`${lien.href}/`);
  return <LienOnglet {...lien} actif={actif} />;
}

// usePathname suspend au pré-rendu d'une adresse à paramètre inconnu (/formations/[slug]) : le même onglet, sans état
// courant, en attendant.
function OngletNavigation(lien: ProprietesLien) {
  return (
    <Suspense fallback={<LienOnglet {...lien} actif={false} />}>
      <LienOngletActif {...lien} />
    </Suspense>
  );
}

// Onglet Lives, rendu par le serveur pour l'élève qui a accès aux lives (components/eleve/barre-onglets.tsx).
export function OngletLives({ pastille }: { pastille: ReactNode }) {
  return (
    <li className="flex">
      <OngletNavigation href="/evenements" libelle="Lives" icone={<Calendrier />} pastille={pastille} />
    </li>
  );
}

// Onglet Parcours, pour le stagiaire inscrit à une session ; la pastille compte ce qu'il doit signer ou remplir.
export function OngletParcours({ pastille }: { pastille: ReactNode }) {
  return (
    <li className="flex">
      <OngletNavigation href="/parcours" libelle="Parcours" icone={<Sceau />} pastille={pastille} />
    </li>
  );
}

// Barre d'onglets de l'élève au téléphone (sous 880 px), à la manière d'une app iOS : Accueil, Parcours (stagiaire inscrit à une
// session), Lives (pour qui y a accès), Rechercher (la palette ⌘K) et Menu (le tiroir de la barre latérale : formations, espaces, catalogue, liens,
// compte) ; trois à cinq colonnes égales. Fixe en bas, au fond de la
// barre latérale avec un filet en haut, 56 px plus la zone de la barre d'accueil d'iOS.
// Sur la page, elle pose --barre-onglets (sa hauteur) sur <html> sous 880 px : la zone de contenu s'en écarte
// (app/(eleve)/layout.tsx), une barre collante se pose au-dessus (components/eleve/boutique/barre-vitrine.tsx) et le
// défilement vers un élément focalisé le garde au-dessus d'elle (scroll-padding-bottom). Les toasts passent en haut de
// l'écran tant qu'elle est affichée (useEcarterToasts). `menu` : le contenu du tiroir ; `lives` : l'onglet Lives
// (OngletLives) ou rien, décidé par le serveur (components/eleve/barre-onglets.tsx).
export function BarreOngletsClient({ menu, parcours, lives }: { menu: ReactNode; parcours: ReactNode; lives: ReactNode }) {
  const barre = useRef<HTMLElement>(null);
  useEcarterToasts(barre, { cote: "bas" });
  return (
    <nav
      ref={barre}
      aria-label="Navigation"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 box-border h-[calc(3.5rem+env(safe-area-inset-bottom))] border-t border-line bg-barre pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ink min-[880px]:hidden",
        "max-[880px]:[html:has(&)]:[--barre-onglets:calc(3.5rem+env(safe-area-inset-bottom))] max-[880px]:[html:has(&)]:scroll-pb-[calc(var(--barre-onglets)+0.75rem)]",
      )}
    >
      <ul className="grid h-full grid-flow-col auto-cols-fr">
        <li className="flex">
          <OngletNavigation href="/" exact libelle="Accueil" icone={<Accueil />} />
        </li>
        {parcours}
        {lives}
        <li className="flex">
          <OuvrirRecherche
            apparence="onglet"
            className={cn("gap-1", ONGLET)}
            marque={
              <Suspense fallback={null}>
                <IciRecherche />
              </Suspense>
            }
          />
        </li>
        <li className="flex">
          <TiroirNavigation
            variante="eleve"
            declencheur={{
              className: ONGLET,
              children: (
                <>
                  <Contenu icone={<Menu />} libelle="Menu" />
                  <Suspense fallback={null}>
                    <IciParMenu />
                  </Suspense>
                </>
              ),
            }}
          >
            {menu}
          </TiroirNavigation>
        </li>
      </ul>
    </nav>
  );
}
