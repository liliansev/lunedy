"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Contrôle segmenté : rail creux de 3 px aux coins de 12 px (rounded-controle), sans filet en clair ; en sombre, cerné
// d'un filet (le creux #0c0b09 se confondait avec le papier #100f0d). Éléments de 32 px aux coins de 9 px, 13,5 px 500
// ; l'élément actif passe sur carte blanche avec l'ombre posée, en encre (en sombre, sur le survol), en 600 et cerné
// d'un filet de contrôle. Le libellé réserve sa largeur en 600 pour que les voisins ne bougent pas au changement.
// Compteur facultatif en mono 11,5 px. Deux modes : - liens (chaque élément a un href) : <nav> de liens, l'actif porte
// aria-current (navigation par l'adresse, ?vue=…) ; - boutons (valeur + onChange) : SegmentedControl de UI SDK (groupe
// radio), un arrêt de tabulation, les flèches cochent en passant, l'indicateur glisse sous l'élément coché. Au doigt,
// chaque élément garde une cible de 44 px de haut (cible-tactile) sans changer le dessin. Le rail ne passe jamais à la
// ligne : sous une largeur de conteneur (le @container le plus proche, en général la colonne de la page), il se replie
// (`repli`) : - "auto" (défaut) : les icônes tombent d'abord (s'il y en a), puis le rail devient un menu ; les seuils
// sont déduits de la largeur des libellés et des compteurs (textes seulement), avec 40 px de marge pour la page ; -
// "menu" : un bouton de menu de la famille des filtres (contour, 38 px, chevron) qui dit « Intitulé : Actif · 435 », et
// la liste des choix avec leur compteur (pastille, dans l'admin aussi depuis le 2026-12-10) ; - "compact" : les icônes
// seules tombent, jamais de menu ; - "aucun" : l'ancien rail (il passe à la ligne s'il manque de place). `seuil` impose
// la largeur de conteneur (en px) sous laquelle le repli se fait, à la place du calcul. Un élément peut disparaître
// sous une largeur de conteneur (`masquerSous`), sauf s'il est l'actif.
export type Seuil = 320 | 360 | 400 | 440 | 480 | 520 | 560 | 600 | 640 | 720 | 800 | 880 | 960 | 1040 | 1200;

export type ElementSegmente = {
  valeur: string;
  libelle: ReactNode;
  icone?: ReactNode;
  compteur?: number | string;
  // Nom accessible complet si le libellé seul est ambigu (« 12 » ne dit pas ce qu'il compte) : remplace libellé et compteur.
  etiquette?: string;
  // Du travail attend derrière ce choix : point de 6 px, dit par `pointLu` aux lecteurs d'écran
  point?: boolean;
  pointLu?: string;
  href?: string;
  // Sous cette largeur de conteneur, l'élément n'est plus proposé (« Côte à côte » au téléphone), sauf s'il est l'actif.
  masquerSous?: Seuil;
};

type PropsCommunes = {
  elements: ElementSegmente[];
  // Nom du groupe pour les lecteurs d'écran (« Affichage », « Filtrer par accès »).
  etiquette: string;
  className?: string;
  // Élargit le rail à toute la ligne, éléments de largeur égale (téléphone).
  pleineLargeur?: boolean;
  repli?: "auto" | "menu" | "compact" | "aucun";
  seuil?: Seuil;
  // Préfixe du bouton replié en menu (« Accès » donne « Accès : Tous · 435 »).
  intitule?: string;
};

type PropsLiens = PropsCommunes & {
  actif: string;
  // "page" pour une autre page, "true" pour un filtre ou une vue de la même page (défaut).
  courant?: "page" | "true";
  scroll?: boolean;
  valeur?: never;
  onChange?: never;
};

type PropsBoutons = PropsCommunes & {
  valeur: string;
  onChange: (valeur: string) => void;
  actif?: never;
};

// Classes écrites en entier pour que Tailwind les voie : masqué sous le seuil (rail, icône, élément), masqué à partir
// du seuil (bouton du menu).
const SOUS: Record<Seuil, string> = {
  320: "@max-[320px]:hidden",
  360: "@max-[360px]:hidden",
  400: "@max-[400px]:hidden",
  440: "@max-[440px]:hidden",
  480: "@max-[480px]:hidden",
  520: "@max-[520px]:hidden",
  560: "@max-[560px]:hidden",
  600: "@max-[600px]:hidden",
  640: "@max-[640px]:hidden",
  720: "@max-[720px]:hidden",
  800: "@max-[800px]:hidden",
  880: "@max-[880px]:hidden",
  960: "@max-[960px]:hidden",
  1040: "@max-[1040px]:hidden",
  1200: "@max-[1200px]:hidden",
};
const DES: Record<Seuil, string> = {
  320: "@min-[320px]:hidden",
  360: "@min-[360px]:hidden",
  400: "@min-[400px]:hidden",
  440: "@min-[440px]:hidden",
  480: "@min-[480px]:hidden",
  520: "@min-[520px]:hidden",
  560: "@min-[560px]:hidden",
  600: "@min-[600px]:hidden",
  640: "@min-[640px]:hidden",
  720: "@min-[720px]:hidden",
  800: "@min-[800px]:hidden",
  880: "@min-[880px]:hidden",
  960: "@min-[960px]:hidden",
  1040: "@min-[1040px]:hidden",
  1200: "@min-[1200px]:hidden",
};
const SEUILS = Object.keys(SOUS).map(Number) as Seuil[];

// Largeur naturelle du rail, estimée sur les textes (Inter 13,5 px en 600 : 7,6 px par signe ; mono 11,5 px : 6,9 px),
// marges de 12 px, écart de 7 px, icône de 15 px, rail de 3 px et écarts de 2 px. null si un libellé n'est pas un texte.
function largeurNaturelle(elements: ElementSegmente[], avecIcones: boolean) {
  let total = 6 + 2 * Math.max(0, elements.length - 1);
  for (const e of elements) {
    if (typeof e.libelle !== "string") return null;
    total += 24 + e.libelle.length * 7.6;
    if (e.compteur !== undefined) total += 7 + String(e.compteur).length * 6.9;
    if (avecIcones && e.icone) total += 22;
  }
  return total;
}
const seuilPour = (largeur: number | null): Seuil | null => (largeur === null ? null : (SEUILS.find((s) => s >= largeur + 40) ?? 1200));

// Pas de défilement dans le rail : il rognerait la zone de toucher.
const RAIL = "inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-controle bg-sunken p-[3px] dark:shadow-[inset_0_0_0_1px_var(--line-strong)]";
// Mesures communes aux deux modes, pour qu'un filtre (liens) et une vue de l'éditeur (boutons) aient la même
// typographie : 13,5 px, écart de 7 px, icône de 15 px, anneau rentré (le rail serré rognerait l'anneau extérieur sur
// le voisin). En mode boutons, elles l'emportent sur la taille sm de la bascule (13 px, 6 px) et sur son contour
// transparent, qui élargissait l'élément de 2 px (constat REGRESSION-socle-8).
const MESURES = "anneau-dedans gap-[7px] text-[0.84375rem] [&_svg]:size-[15px]";
const ELEMENT = cn(
  "relative cible-tactile inline-flex h-8 shrink-0 items-center justify-center rounded-segment px-3 font-medium whitespace-nowrap text-ink-2 transition-[background-color,color,box-shadow] duration-180 ease-fil hover:text-ink active:text-ink active:duration-0 [&_svg]:shrink-0 [&_svg]:text-ink-3",
  MESURES,
);
const ACTIF = "bg-surface font-semibold text-ink shadow-[0_0_0_1px_var(--control-line),var(--elev-pose)] dark:bg-choisi [&_svg]:text-ink";
const COMPTEUR = "text-[0.71875rem] font-medium text-ink-3 tabular-nums";

function Contenu({ element, sansIcone }: { element: ElementSegmente; sansIcone?: string }) {
  return (
    <>
      {element.icone ? <span className={cn("inline-flex", sansIcone)}>{element.icone}</span> : null}
      {/* Deux couches superposées : la largeur en 600 (invisible) et le libellé à la graisse de l'élément */}
      <span className="grid *:col-start-1 *:row-start-1">
        <span aria-hidden="true" className="invisible font-semibold">
          {element.libelle}
        </span>
        <span>{element.libelle}</span>
      </span>
      {element.compteur !== undefined ? <span className={COMPTEUR}>{element.compteur}</span> : null}
      <PointAttente element={element} />
    </>
  );
}

function PointAttente({ element }: { element: ElementSegmente }) {
  if (!element.point) return null;
  return (
    <>
      <span className="size-1.5 shrink-0 rounded-full bg-marque-trait" aria-hidden="true" />
      {element.pointLu ? <span className="sr-only">{`, ${element.pointLu}`}</span> : null}
    </>
  );
}

// Largeur du @container le plus proche (null avant la mesure, au rendu serveur) : sert à ne pas rendre un élément
// `masquerSous` du SegmentedControl, dont le focus itinérant ne saute pas un élément display:none (bêta UI SDK).
function useLargeurConteneur(ref: RefObject<HTMLElement | null>, actif: boolean) {
  const [largeur, setLargeur] = useState<number | null>(null);
  useEffect(() => {
    if (!actif || !ref.current) return;
    let conteneur: HTMLElement | null = ref.current.parentElement;
    while (conteneur && getComputedStyle(conteneur).containerType === "normal") conteneur = conteneur.parentElement;
    const cible = conteneur ?? document.documentElement;
    const observateur = new ResizeObserver(([entree]) => setLargeur(entree?.contentBoxSize[0]?.inlineSize ?? cible.clientWidth));
    observateur.observe(cible);
    return () => observateur.disconnect();
  }, [ref, actif]);
  return largeur;
}

export function ControleSegmente(props: PropsLiens | PropsBoutons) {
  const { elements, etiquette, className, pleineLargeur, repli = "auto", seuil, intitule } = props;
  const largeur = pleineLargeur && "flex w-full [&>*]:flex-1";
  const valeurActive = props.onChange ? props.valeur : props.actif;
  const mesure = useRef<HTMLSpanElement>(null);
  const aMesurer = Boolean(props.onChange) && elements.some((e) => e.masquerSous);
  const largeurConteneur = useLargeurConteneur(mesure, aMesurer);

  // Seuils : icônes qui tombent (compact) puis menu.
  const avecIcones = elements.some((e) => e.icone);
  const visibles = elements.filter((e) => !e.masquerSous || e.valeur === valeurActive);
  let seuilIcones: Seuil | null = null;
  let seuilMenu: Seuil | null = null;
  if (repli === "compact") seuilIcones = seuil ?? seuilPour(largeurNaturelle(visibles, true));
  else if (repli === "menu") seuilMenu = seuil ?? seuilPour(largeurNaturelle(visibles, true));
  else if (repli === "auto") {
    seuilMenu = seuil ?? seuilPour(largeurNaturelle(visibles, false));
    if (avecIcones && !seuil) {
      const s = seuilPour(largeurNaturelle(visibles, true));
      if (s !== null && seuilMenu !== null && s > seuilMenu) seuilIcones = s;
    }
  }
  const sansIcone = seuilIcones ? SOUS[seuilIcones] : undefined;
  const masque = (e: ElementSegmente) => (e.masquerSous && e.valeur !== valeurActive ? SOUS[e.masquerSous] : undefined);
  // Mode boutons, une fois la largeur connue : l'élément masqué n'est plus rendu du tout (la classe ne vaut que pour le
  // premier rendu).
  const rendu = (e: ElementSegmente) => !e.masquerSous || e.valeur === valeurActive || largeurConteneur === null || largeurConteneur >= e.masquerSous;
  const actif = elements.find((e) => e.valeur === valeurActive) ?? elements[0];

  // Bouton du menu replié : « Intitulé : Actif · compteur » et chevron, de la famille des filtres.
  const declencheur = seuilMenu ? (
    <MenuTrigger
      render={
        <Button
          variant="outline"
          className={cn("h-[38px] max-w-full gap-2 px-3 font-normal", pleineLargeur && "w-full", DES[seuilMenu])}
          aria-label={`${etiquette}${FINE}: ${actif?.etiquette ?? (typeof actif?.libelle === "string" ? actif.libelle : "")}. Changer`}
        />
      }
    >
      {intitule ? (
        <span className="text-ink-3">
          {intitule}
          {FINE}:
        </span>
      ) : null}
      {actif?.icone ? <span className="inline-flex text-ink-3 [&_svg]:size-[15px]">{actif.icone}</span> : null}
      <span className="min-w-0 truncate font-medium text-ink">{actif?.libelle}</span>
      {actif?.compteur !== undefined ? <span className={COMPTEUR}>{actif.compteur}</span> : null}
      <ChevronDown className={cn("text-ink-3", pleineLargeur && "ml-auto")} strokeWidth={1.75} aria-hidden="true" />
    </MenuTrigger>
  ) : null;
  const choix = (e: ElementSegmente) => (
    <>
      {e.icone ? <MenuItemIcon>{e.icone}</MenuItemIcon> : null}
      <span className="flex-1">{e.libelle}</span>
      {e.compteur !== undefined ? <span className={COMPTEUR}>{e.compteur}</span> : null}
      <PointAttente element={e} />
    </>
  );
  const racine = cn(seuilMenu && "inline-flex max-w-full", seuilMenu && pleineLargeur && "flex w-full", className);
  const contenuMenu = "w-auto max-w-[calc(100vw-24px)] min-w-(--anchor-width)";

  if (props.onChange) {
    const { valeur, onChange } = props;
    const rail = (
      <SegmentedControl
        aria-label={etiquette}
        value={valeur}
        // Un contrôle segmenté a toujours un élément coché : un second clic sur lui ne le décoche pas.
        onValueChange={(v) => {
          if (v !== null && v !== valeur) onChange(v);
        }}
        largeur={pleineLargeur ? "pleine" : "auto"}
        className={cn(repli === "aucun" && "flex-wrap", seuilMenu ? SOUS[seuilMenu] : className)}
      >
        <SegmentedControlIndicator />
        {elements.filter(rendu).map((element) => (
          <SegmentedControlItem key={element.valeur} value={element.valeur} aria-label={element.etiquette} className={masque(element)}>
            <Contenu element={element} sansIcone={sansIcone} />
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    );
    const sonde = aMesurer ? <span ref={mesure} hidden /> : null;
    if (!seuilMenu)
      return (
        <>
          {sonde}
          {rail}
        </>
      );
    return (
      <div className={racine}>
        {sonde}
        {rail}
        <Menu>
          {declencheur}
          <MenuContent className={contenuMenu}>
            <MenuRadioGroup
              aria-label={etiquette}
              value={valeur}
              onValueChange={(v) => {
                if (v !== valeur) onChange(v);
              }}
            >
              {elements.map((e) => (
                <MenuRadioItem key={e.valeur} value={e.valeur} aria-label={e.etiquette}>
                  {choix(e)}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </div>
    );
  }

  const { courant = "true", scroll = false } = props;
  const liens = elements.map((element) => {
    const estActif = element.valeur === valeurActive;
    return (
      <Link
        key={element.valeur}
        href={element.href ?? "#"}
        scroll={scroll}
        aria-current={estActif ? courant : undefined}
        aria-label={element.etiquette}
        className={cn(ELEMENT, estActif && ACTIF, masque(element))}
      >
        <Contenu element={element} sansIcone={sansIcone} />
      </Link>
    );
  });
  if (!seuilMenu) {
    return (
      <nav aria-label={etiquette} className={cn(RAIL, largeur, className)}>
        {liens}
      </nav>
    );
  }
  return (
    <nav aria-label={etiquette} className={racine}>
      <div className={cn(RAIL, largeur, SOUS[seuilMenu])}>{liens}</div>
      <Menu>
        {declencheur}
        <MenuContent className={contenuMenu}>
          {elements.map((e) => {
            const estActif = e.valeur === valeurActive;
            return (
              <MenuItem
                key={e.valeur}
                render={<Link href={e.href ?? "#"} scroll={scroll} />}
                aria-current={estActif ? courant : undefined}
                aria-label={e.etiquette}
              >
                {choix(e)}
                {estActif ? <Check strokeWidth={2} aria-hidden="true" /> : <span className="size-4" aria-hidden="true" />}
              </MenuItem>
            );
          })}
        </MenuContent>
      </Menu>
    </nav>
  );
}
