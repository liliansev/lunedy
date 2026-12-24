"use client";

import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { useRaccourci } from "@/components/raccourcis/registre";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export type OngletLecon = {
  valeur: "description" | "commentaires" | "notes" | "chapitres";
  libelle: string;
  contenu: ReactNode;
  // Nombre écrit après le libellé, en mono (« Questions 2 ») ; le contenu de l'onglet peut le tenir à jour
  // (useCompteOnglet), par exemple quand l'élève publie une question.
  compte?: number;
  // Reste monté hors de l'onglet ouvert : une note ou une question en cours de saisie survit au changement d'onglet.
  garderMonte?: boolean;
};

const Comptes = createContext<((valeur: OngletLecon["valeur"], compte: number) => void) | null>(null);

// Le contenu d'un onglet tient son compte à jour (sans effet hors des onglets : leçon sans vidéo).
export function useCompteOnglet(valeur: OngletLecon["valeur"], compte: number) {
  const signaler = use(Comptes);
  useEffect(() => {
    signaler?.(valeur, compte);
  }, [signaler, valeur, compte]);
}

// Onglets soulignés juste sous le titre d'une leçon vidéo : Description (quand la leçon en a une), Questions, Notes, et
// Chapitres quand la vidéo en a, le premier ouvert. Pas de chiffre à côté du libellé : le nombre de questions ou de
// notes n'est dit qu'aux lecteurs d'écran. Les quatre tiennent en 393 px, et sur un téléphone de 360 px (2026-11-19) :
// sous 480 px de page, les marges des onglets se resserrent (6 px, puis 5 px sous 370 px, au lieu de 8) et l'écart
// entre eux tombe ; la police reste à 15 px. Une longue description (leçons importées de Circle) ne repousse plus les
// autres onglets sous le premier écran. Un lien vers une question (#commentaire-…, depuis un e-mail par exemple) ouvre
// l'onglet Questions et y descend. Le contenu des onglets garde la mesure de la leçon. Les touches 1 à 4 ouvrent
// l'onglet de ce rang (hors du lecteur et des champs) et ramènent la liste dans la vue si la page a défilé plus bas.
// `actions` (2026-11-13) : les actions de la leçon au bout de la ligne des onglets dès 700 px de page, au-dessus d'eux
// en dessous ; le filet court sous toute la ligne.
export function OngletsLecon({ onglets, actions, className }: { onglets: OngletLecon[]; actions?: ReactNode; className?: string }) {
  const [onglet, setOnglet] = useState<string>(onglets[0]?.valeur ?? "notes");
  const [comptes, setComptes] = useState<Partial<Record<OngletLecon["valeur"], number>>>({});
  const signaler = useCallback((valeur: OngletLecon["valeur"], compte: number) => {
    setComptes((avant) => (avant[valeur] === compte ? avant : { ...avant, [valeur]: compte }));
  }, []);
  const avecCommentaires = onglets.some((o) => o.valeur === "commentaires");
  const liste = useRef<HTMLDivElement>(null);
  const choisir = useCallback((valeur: string) => {
    setOnglet(valeur);
    // Le cadre de la liste porte la marge de défilement (scroll-mt-4), pas la liste elle-même.
    const el = liste.current?.closest<HTMLElement>("[data-slot=scroll-area]") ?? liste.current;
    if (el && el.getBoundingClientRect().top < 0)
      el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    if (!avecCommentaires) return;
    const ouvrir = () => {
      if (!location.hash.startsWith("#commentaire-")) return;
      setOnglet("commentaires");
      requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" }));
    };
    ouvrir();
    window.addEventListener("hashchange", ouvrir);
    return () => window.removeEventListener("hashchange", ouvrir);
  }, [avecCommentaires]);

  return (
    <Comptes value={signaler}>
      <Tabs value={onglet} onValueChange={(v) => v && setOnglet(v)} className={className}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-[linear-gradient(var(--line),var(--line))] bg-[length:100%_1px] bg-bottom bg-no-repeat">
          <TabsList
            ref={liste}
            aria-label="Contenu de la leçon"
            className={cn(
              "scroll-mt-4 bg-none",
              "@max-[480px]/lecon:[--onglet-marge:0.375rem] @max-[370px]/lecon:[--onglet-marge:0.3125rem] @max-[480px]/lecon:[&_[role=tablist]]:gap-0 @max-[480px]/lecon:[&_[role=tab]]:gap-1",
              actions && "min-w-0 basis-full @min-[700px]/lecon:flex-1 @min-[700px]/lecon:basis-0",
            )}
          >
            {onglets.map((o, rang) => {
              const compte = comptes[o.valeur] ?? o.compte;
              return (
                <Onglet key={o.valeur} valeur={o.valeur} libelle={o.libelle} rang={rang} choisir={choisir}>
                  {/* Libellé en deux couches, comme le composant partagé : la largeur en 600 réservée, les voisins ne
                    bougent pas quand l'onglet devient actif. */}
                  <span className="grid *:col-start-1 *:row-start-1">
                    <span aria-hidden="true" className="invisible font-semibold">
                      {o.libelle}
                    </span>
                    <span>{o.libelle}</span>
                  </span>
                  {compte ? <span className="sr-only"> ({compte})</span> : null}
                </Onglet>
              );
            })}
          </TabsList>
          {actions ? <div className="@max-[699px]/lecon:order-first">{actions}</div> : null}
        </div>
        {onglets.map((o) => (
          <TabsPanel key={o.valeur} value={o.valeur} keepMounted={o.garderMonte} className="max-w-lecon pt-4">
            {o.contenu}
          </TabsPanel>
        ))}
      </Tabs>
    </Comptes>
  );
}

// Un onglet et sa touche (son rang, de 1 à 9), montrée en infobulle.
function Onglet({
  valeur,
  libelle,
  rang,
  choisir,
  children,
}: {
  valeur: string;
  libelle: string;
  rang: number;
  choisir: (valeur: string) => void;
  children: ReactNode;
}) {
  const touche = String(rang + 1);
  useRaccourci(touche, () => choisir(valeur), { description: `Onglet ${libelle}`, groupe: "Leçon", actif: rang < 9 });
  return (
    <AvecRaccourci libelle={libelle} touches={touche} side="bottom">
      <TabsTab value={valeur}>{children}</TabsTab>
    </AvecRaccourci>
  );
}
