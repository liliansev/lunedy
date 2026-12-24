"use client";

import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { ControleSegmente } from "@/components/controle-segmente";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export type Volet = {
  cle: string;
  libelle: string;
  // Devant le libellé (numéro d'un critère, icône), dans les deux dispositions
  icone?: ReactNode;
  // Seconde ligne du rail (disposition « cote », dès 860 px de conteneur) : l'état ou le résumé du volet
  detail?: ReactNode;
  // Du travail attend dans ce volet : point de 6 px en `marque-trait`, comme les onglets de section ; `pointLu` le dit
  // aux lecteurs d'écran
  point?: boolean;
  pointLu?: string;
  // Nombre d'éléments, dit aux lecteurs d'écran seulement (2026-12-10, « Pas de chiffres à côté des titres »)
  compteur?: number;
  contenu: ReactNode;
};

// Onglet qui en réunit plusieurs (« Dossier » : documents, facturation, suivi) : un contrôle segmenté en tête du volet
// choisit la page montrée. L'adresse porte la clé de cette page, jamais celle du groupe : les liens d'avant tiennent.
export type GroupeVolets = Omit<Volet, "contenu"> & { sous: Volet[] };

type VoletOuGroupe = Volet | GroupeVolets;
const feuilles = (v: VoletOuGroupe): Volet[] => ("sous" in v ? v.sous : [v]);

// Onglets en page : une page longue se range en volets. Tous les panneaux sont rendus par le serveur ; changer de volet
// n'est qu'un changement d'affichage, l'adresse suit (`?onglet=`, ou `parametre`, réécrit par history.replaceState,
// sans aller-retour RSC ; le premier volet n'en a pas), retour et avance du navigateur aussi. Une ancre vers un élément
// d'un volet fermé (anciens liens `#tag-participants`, `#indicateur-12`…) ouvre ce volet et y descend. Dispositions : «
// haut », la rangée d'onglets de UI SDK (components/ui/tabs.tsx : 46 px, souligné à l'encre, défile au téléphone) ; «
// cote », la même rangée au téléphone, et dès 860 px de conteneur un rail de 228 px à gauche (comme les étapes d'une
// offre, components/admin/offres/etapes.tsx), collé en haut pendant le défilement, avec une seconde ligne par volet
// (`detail`) et le volet ouvert à droite.
export function OngletsVolets({
  volets,
  initial,
  etiquette,
  parametre = "onglet",
  disposition = "haut",
  className,
}: {
  volets: VoletOuGroupe[];
  initial?: string;
  etiquette: string;
  parametre?: string;
  disposition?: "haut" | "cote";
  className?: string;
}) {
  const premier = feuilles(volets[0]!)[0]!.cle;
  const existe = (cle: string | null | undefined): cle is string => volets.some((v) => feuilles(v).some((f) => f.cle === cle));
  const [ouvert, setOuvert] = useState(() => (existe(initial) ? initial : premier));
  const onglet = volets.find((v) => feuilles(v).some((f) => f.cle === ouvert))!.cle;
  // Rail vertical affiché (disposition « cote », conteneur assez large) : les flèches haut et bas passent d'un volet à l'autre
  const [rail, setRail] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const cote = disposition === "cote";

  // Retour et avance du navigateur : le volet suit l'adresse
  useEffect(() => {
    const suivre = () => {
      const demande = new URLSearchParams(window.location.search).get(parametre);
      setOuvert(volets.some((v) => feuilles(v).some((f) => f.cle === demande)) ? demande! : premier);
    };
    window.addEventListener("popstate", suivre);
    return () => window.removeEventListener("popstate", suivre);
  }, [volets, parametre, premier]);

  // Ancre vers un élément d'un volet : ce volet s'ouvre, puis la page y descend
  useEffect(() => {
    const versAncre = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const cible = racine.current?.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
      const cle = cible?.closest<HTMLElement>("[data-volet]")?.dataset.volet;
      if (!cible || !cle) return;
      setOuvert(cle);
      requestAnimationFrame(() => cible.scrollIntoView({ block: "start" }));
    };
    versAncre();
    window.addEventListener("hashchange", versAncre);
    return () => window.removeEventListener("hashchange", versAncre);
  }, []);

  useEffect(() => {
    const el = racine.current;
    if (!cote || !el) return;
    const observateur = new ResizeObserver(([entree]) => setRail((entree?.contentRect.width ?? 0) >= 860));
    observateur.observe(el);
    return () => observateur.disconnect();
  }, [cote]);

  // Le volet ouvert dans la vue de la rangée (téléphone, `?critere=5` à l'arrivée), sans faire défiler la page
  useEffect(() => {
    const onglet = racine.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    let zone = onglet?.parentElement ?? null;
    const defile = (el: HTMLElement) => el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX);
    while (zone && zone !== racine.current && !defile(zone)) zone = zone.parentElement;
    if (!onglet || !zone || zone === racine.current) return;
    const o = onglet.getBoundingClientRect();
    const z = zone.getBoundingClientRect();
    if (o.left - 24 < z.left) zone.scrollLeft += o.left - 24 - z.left;
    else if (o.right + 24 > z.right) zone.scrollLeft += o.right + 24 - z.right;
  }, [ouvert, rail]);

  function changer(cle: string) {
    setOuvert(cle);
    const adresse = new URL(window.location.href);
    if (cle === premier) adresse.searchParams.delete(parametre);
    else adresse.searchParams.set(parametre, cle);
    // Une ancre vers un autre volet n'a plus de sens
    window.history.replaceState(window.history.state, "", `${adresse.pathname}${adresse.search}`);
  }

  return (
    <div ref={racine} className={cn("@container/volets min-w-0", className)}>
      <Tabs
        value={onglet}
        onValueChange={(cle) => {
          const v = volets.find((x) => x.cle === cle);
          if (v && cle !== onglet) changer(feuilles(v)[0]!.cle);
        }}
        orientation={rail ? "vertical" : "horizontal"}
        className={cn(
          "min-w-0 gap-5",
          cote && "@min-[860px]/volets:grid @min-[860px]/volets:grid-cols-[228px_minmax(0,1fr)] @min-[860px]/volets:items-start @min-[860px]/volets:gap-8",
        )}
      >
        <TabsList aria-label={etiquette} className={cote ? RAIL_CADRE : undefined} classeListe={cote ? RAIL_LISTE : undefined}>
          {volets.map((v) => (
            // Enfants à clé : UI SDK les repasse en tableau dans ses props, et React réclame une clé à chacun
            <TabsTab key={v.cle} value={v.cle} className={cote ? RAIL_ONGLET : undefined}>
              {v.icone ? (
                // Dans le rail, à la hauteur de la première ligne du libellé (1lh), même s'il passe sur deux lignes
                <span key="icone" className="flex shrink-0 items-center @min-[860px]/volets:h-[1lh]">
                  {v.icone}
                </span>
              ) : null}
              <span key="libelle" className="grid min-w-0 gap-px">
                {/* Deux couches : la largeur en 600 (invisible) et le libellé à la graisse de l'onglet */}
                <span className="grid *:col-start-1 *:row-start-1">
                  <span aria-hidden="true" className={cn("invisible font-semibold", cote && "@min-[860px]/volets:hidden")}>
                    {v.libelle}
                  </span>
                  <span>{v.libelle}</span>
                </span>
                {cote && v.detail ? <span className="hidden text-xs leading-snug font-normal text-ink-3 @min-[860px]/volets:block">{v.detail}</span> : null}
              </span>
              {v.point ? (
                <Fragment key="point">
                  {/* Dans le rail, sur la première ligne ; la seconde ligne le dit déjà quand il y en a une : le point s'efface */}
                  <span
                    aria-hidden="true"
                    className={cn("flex shrink-0 items-center @min-[860px]/volets:h-[1lh]", cote && v.detail && "@min-[860px]/volets:hidden")}
                  >
                    <span className="size-1.5 rounded-full bg-marque-trait @max-[400px]:-mx-0.5 @max-[400px]:size-1" />
                  </span>
                  {v.pointLu ? <span className="sr-only">{`, ${v.pointLu}`}</span> : null}
                </Fragment>
              ) : null}
              {v.compteur ? (
                <span key="compteur" className="sr-only">
                  {" "}
                  ({formaterNombre(v.compteur)})
                </span>
              ) : null}
            </TabsTab>
          ))}
        </TabsList>
        {volets.map((v) => (
          <TabsPanel key={v.cle} value={v.cle} keepMounted className="grid min-w-0 content-start gap-4 [&[hidden]]:hidden">
            {"sous" in v ? (
              <ControleSegmente
                etiquette={v.libelle}
                valeur={v.cle === onglet ? ouvert : v.sous[0]!.cle}
                onChange={changer}
                elements={v.sous.map((s) => ({ valeur: s.cle, libelle: s.libelle, point: s.point, pointLu: s.pointLu }))}
              />
            ) : null}
            {feuilles(v).map((f, i) => (
              <div
                key={f.cle}
                data-volet={f.cle}
                hidden={"sous" in v && (v.cle === onglet ? f.cle !== ouvert : i > 0)}
                className="grid min-w-0 content-start gap-4 [&[hidden]]:hidden"
              >
                {f.contenu}
              </div>
            ))}
          </TabsPanel>
        ))}
      </Tabs>
    </div>
  );
}

// Rail (disposition « cote », dès 860 px de conteneur) : ni fond ni filet, collé en haut (`sticky!` : la zone de
// défilement de la rangée est `relative`) ; volets empilés de 44 px au moins, contenu calé en haut (numéro et point sur
// la première ligne du libellé, qui passe à la ligne sans réserve de graisse), coins de 10 px, survol `hover`, volet
// ouvert sur `accent-soft` en 600, sans soulignement (le dessin des étapes d'une offre).
const RAIL_CADRE = "@min-[860px]/volets:sticky! @min-[860px]/volets:top-6 @min-[860px]/volets:mx-0 @min-[860px]/volets:bg-none";
const RAIL_LISTE = "@min-[860px]/volets:w-full @min-[860px]/volets:flex-col @min-[860px]/volets:gap-0.5!";
const RAIL_ONGLET = cn(
  "@min-[860px]/volets:flex @min-[860px]/volets:h-auto @min-[860px]/volets:min-h-11 @min-[860px]/volets:w-full @min-[860px]/volets:items-start @min-[860px]/volets:justify-start @min-[860px]/volets:gap-3",
  "@min-[860px]/volets:rounded-md @min-[860px]/volets:px-2.5 @min-[860px]/volets:py-2 @min-[860px]/volets:text-left @min-[860px]/volets:whitespace-normal",
  "@min-[860px]/volets:text-ink-2 @min-[860px]/volets:hover:bg-hover @min-[860px]/volets:active:bg-hover",
  "@min-[860px]/volets:data-[selected]:bg-accent-soft @min-[860px]/volets:data-[selected]:text-ink @min-[860px]/volets:after:hidden",
);
