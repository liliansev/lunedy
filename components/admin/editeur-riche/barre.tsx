"use client";

import {
  Bold,
  Braces,
  ChevronDown,
  Code,
  FileCode,
  FlaskConical,
  Globe,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  SquareFunction,
  type LucideIcon,
} from "lucide-react";
import { Fragment, useRef, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIcon, MenuTrigger } from "@/components/ui/menu";
import { Toggle } from "@/components/ui/toggle";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@/components/ui/toolbar";
import { MODELES_BAC_A_SABLE } from "@/lib/bac-a-sable/modeles";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { TypeBacASable } from "@/lib/validations/bac-a-sable";

// Barre d'outils commune aux deux façons d'écrire (texte mis en forme, Markdown brut) : mêmes boutons, mêmes icônes,
// même ordre. Ce fichier ne charge pas l'éditeur riche : la source Markdown s'en sert sans lui.

export type Mise = "h2" | "gras" | "italique" | "puces" | "numeros" | "encadre" | "code" | "lien";

export const OUTILS: { mise: Mise; libelle: string; Icone: LucideIcon; raccourci?: string }[] = [
  { mise: "h2", libelle: "Titre de section", Icone: Heading2 },
  { mise: "gras", libelle: "Gras", Icone: Bold, raccourci: "B" },
  { mise: "italique", libelle: "Italique", Icone: Italic, raccourci: "I" },
  { mise: "puces", libelle: "Liste à puces", Icone: List },
  { mise: "numeros", libelle: "Liste numérotée", Icone: ListOrdered },
  { mise: "encadre", libelle: "Encadré", Icone: Quote },
  { mise: "code", libelle: "Code", Icone: Code },
  { mise: "lien", libelle: "Lien", Icone: Link2, raccourci: "K" },
];

const ICONES_BAC: Record<TypeBacASable, LucideIcon> = { expression: SquareFunction, code: Braces, http: Globe };

// Outil de la barre, icône seule (32 px, anneau rentré). Texte mis en forme (`actif` connu) : une bascule enfoncée tant
// que la sélection porte la mise en forme (gras, italique…), qui rejoint la navigation de la barre ; la source Markdown
// n'a pas d'état : un bouton d'action. Avec `render` (le lien, qui ouvre une fenêtre), un bouton d'action aussi, au fond
// de survol quand la sélection est un lien.
export function BoutonOutil({
  libelle,
  Icone,
  raccourci,
  actif,
  disabled,
  onClick,
  render,
}: {
  libelle: string;
  Icone: LucideIcon;
  raccourci?: string;
  actif?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  render?: ComponentProps<typeof ToolbarButton>["render"];
}) {
  const commun = {
    "aria-label": libelle,
    "aria-keyshortcuts": raccourci ? `Meta+${raccourci} Control+${raccourci}` : undefined,
    title: raccourci ? `${libelle} (⌘${raccourci})` : libelle,
    disabled,
    // Garder la sélection du texte : le clic ne retire pas le focus du champ.
    onMouseDown: (e: MouseEvent) => e.preventDefault(),
  };
  if (actif !== undefined && !render)
    return (
      <Toggle {...commun} variant="outil" size="icone" pressed={actif} onPressedChange={() => onClick?.()}>
        <Icone strokeWidth={1.75} aria-hidden="true" />
      </Toggle>
    );
  return (
    <ToolbarButton {...commun} size="icone" onClick={onClick} render={render} className={actif ? "bg-hover text-ink" : undefined}>
      <Icone strokeWidth={1.75} aria-hidden="true" />
    </ToolbarButton>
  );
}

// Rangée d'outils : un seul arrêt de tabulation, les flèches passent d'un outil à l'autre (focus itinérant). Une seule
// ligne qui défile au besoin : au téléphone, plus de retour à la ligne ni de séparateur orphelin ; le bord où il reste
// des outils s'estompe (`fondu-defilement-x`), sans quoi deux outils étaient hors de vue sans que rien ne le dise. `outil` rend chaque
// bouton (le lien du texte mis en forme ouvre une fenêtre, d'où un rendu à part).
// Éditeur étroit (`@container` de EditeurMarkdown) : la barre se serre (plus d'écart entre deux outils, filets collés,
// « Bac à sable » à son icône seule) et tous ses outils tiennent sur un téléphone de 390 px ; sans quoi le fondu tombait
// juste avant un outil caché et n'estompait que du vide. Seuil : la largeur où la barre aérée tient à côté de la
// bascule « Markdown », 440 px, ou 600 px quand elle porte le menu des bacs à sable ou des outils ajoutés.
const SERREE = {
  etroite: { barre: "gap-0 @min-[440px]:gap-0.5", filet: "data-vertical:mx-0 @min-[440px]:data-vertical:mx-1", bouton: "", mot: "", chevron: "" },
  large: {
    barre: "gap-0 @min-[600px]:gap-0.5",
    filet: "data-vertical:mx-0 @min-[600px]:data-vertical:mx-1",
    bouton: "px-2 @min-[600px]:px-2.5",
    mot: "hidden @min-[600px]:inline",
    chevron: "hidden @min-[600px]:block",
  },
};

export function RangeeOutils({
  outil,
  bacASable,
  insererBac,
  focusApresBac,
  outils,
}: {
  outil: (o: (typeof OUTILS)[number]) => ReactNode;
  bacASable?: boolean;
  insererBac: (source: string) => void;
  // Élément qui reprend le focus après une insertion (le champ) ; sinon le bouton du menu (Échap).
  focusApresBac: () => HTMLElement | null;
  outils?: ReactNode;
}) {
  const insere = useRef(false);
  const declencheur = useRef<HTMLButtonElement>(null);
  const serree = bacASable || outils ? SERREE.large : SERREE.etroite;
  return (
    <Toolbar aria-label="Mise en forme" className={cn("fondu-defilement-x flex-1", serree.barre)}>
      {OUTILS.map((o, i) => (
        <Fragment key={o.mise}>
          {i === 3 || i === 6 ? <ToolbarSeparator className={serree.filet} /> : null}
          {outil(o)}
        </Fragment>
      ))}
      {bacASable ? (
        <>
          <ToolbarSeparator className={serree.filet} />
          {/* Bac à sable : un bloc ```bac-a-sable prérempli à adapter (schéma : lib/validations/bac-a-sable.ts) */}
          <Menu>
            <ToolbarButton
              ref={declencheur}
              render={<MenuTrigger />}
              aria-label="Insérer un bac à sable"
              title="Insérer un bac à sable"
              onMouseDown={(e) => e.preventDefault()}
              className={serree.bouton}
            >
              <FlaskConical strokeWidth={1.75} aria-hidden="true" />
              <span className={serree.mot}>Bac à sable</span>
              <ChevronDown className={cn("size-3.5 text-ink-3", serree.chevron)} strokeWidth={1.75} aria-hidden="true" />
            </ToolbarButton>
            <MenuContent
              align="start"
              finalFocus={() => {
                if (!insere.current) return declencheur.current;
                insere.current = false;
                return focusApresBac() ?? declencheur.current;
              }}
              className="w-auto min-w-64"
            >
              <MenuGroup>
                <MenuGroupLabel>Insérer un bac à sable</MenuGroupLabel>
                {MODELES_BAC_A_SABLE.map((modele) => {
                  const Icone = ICONES_BAC[modele.type];
                  return (
                    <MenuItem
                      key={modele.type}
                      onSelect={() => {
                        insere.current = true;
                        insererBac(modele.texte);
                      }}
                      className="items-start"
                    >
                      <MenuItemIcon>
                        <Icone className="mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                      </MenuItemIcon>
                      <span className="grid gap-0.5">
                        <span className="font-medium">{modele.libelle}</span>
                        <span className="texte-meta text-ink-3">{typographie(modele.description)}</span>
                      </span>
                    </MenuItem>
                  );
                })}
              </MenuGroup>
            </MenuContent>
          </Menu>
        </>
      ) : null}
      {outils ? (
        <>
          <ToolbarSeparator className={serree.filet} />
          {outils}
        </>
      ) : null}
    </Toolbar>
  );
}

// Bascule discrète vers la source Markdown brute (cas tordus : tableau à retoucher, bloc collé tel quel) : enfoncée, on
// écrit le Markdown. Sous 480 px d'éditeur (téléphone), l'icône seule : le mot prenait la place de deux outils, que la
// barre cachait à droite (le conteneur est l'éditeur, `@container` de EditeurMarkdown).
export function BasculeMarkdown({ source, onChange, libelle }: { source: boolean; onChange: (source: boolean) => void; libelle: string }) {
  return (
    <Toggle
      variant="outil"
      size="sm"
      pressed={source}
      onPressedChange={(enfoncee) => onChange(enfoncee)}
      aria-label={`Markdown brut, ${libelle.toLowerCase()}`}
      title={source ? "Revenir au texte mis en forme" : "Écrire le Markdown brut"}
      className="flex-none px-2 text-ink-3 @min-[480px]:px-2.5"
    >
      <FileCode strokeWidth={1.75} aria-hidden="true" />
      <span className="hidden @min-[480px]:inline">Markdown</span>
    </Toggle>
  );
}

// Texte du bloc d'un modèle (```bac-a-sable … ```), sans ses clôtures.
export function sourceDuModele(texte: string) {
  return texte.replace(/^```bac-a-sable\n/, "").replace(/\n```\s*$/, "");
}
