"use client";

import { Search } from "lucide-react";
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useComposantDiffere } from "@/components/composant-differe";
import { Loupe } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCloseIcon, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LONGUEUR_MIN } from "@/lib/recherche-bornes";
import { cn } from "@/lib/utils";

// Bouton de recherche de l'élève (⌘K ou Ctrl+K, ou le bouton) et sa fenêtre ; ce qu'elle contient est dans palette.tsx,
// chargé une fois la page au repos (20 Ko de moins à la première visite). Trois apparences : `barre`, bouton large
// « Rechercher… ⌘K » pour la barre latérale claire de l'élève ; `icone`, bouton icône (barre de la leçon) ; `onglet`,
// icône et libellé « Rechercher » de la barre d'onglets du téléphone (components/eleve/barre-onglets-client.tsx, qui donne
// ses classes par `className`). Plusieurs boutons peuvent vivre dans la page (barre latérale et barre d'onglets, l'une
// cachée par CSS) : le raccourci n'ouvre qu'une palette, celle du bouton visible.

type Apparence = "barre" | "icone" | "onglet";

const importerPalette = () => import("@/components/eleve/recherche/palette").then((m) => m.Palette);

// Attend que la page soit affichée et le navigateur au repos (Safari n'a pas requestIdleCallback : une seconde après).
function auRepos(faire: () => void) {
  let annuler = () => {};
  const planifier = () => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(faire, { timeout: 5000 });
      annuler = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(faire, 1000);
      annuler = () => window.clearTimeout(id);
    }
  };
  if (document.readyState === "complete") planifier();
  else window.addEventListener("load", planifier, { once: true });
  return () => {
    window.removeEventListener("load", planifier);
    annuler();
  };
}

// Bouton visible (l'autre est caché par CSS, ou absent) : seul lui lie ⌘K, pour qu'une seule déclaration réponde.
function useVisible(element: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const mesurer = () => {
      const el = element.current;
      setVisible(Boolean(el && (typeof el.checkVisibility === "function" ? el.checkVisibility() : el.offsetParent !== null)));
    };
    mesurer();
    window.addEventListener("resize", mesurer);
    return () => window.removeEventListener("resize", mesurer);
  }, [element]);
  return visible;
}

// ——— Bouton et palette

// `marque` : rendue dans le bouton de l'apparence `onglet` (la barre d'onglets y pose la marque de la page courante).
export function OuvrirRecherche({ apparence = "barre", className, marque }: { apparence?: Apparence; className?: string; marque?: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const [Palette, chargerPalette] = useComposantDiffere(importerPalette);
  const declencheur = useRef<HTMLButtonElement>(null);
  // Listé dans l'aide « ? » par components/raccourcis/raccourcis-espace.tsx : pas de description ici.
  const visible = useVisible(declencheur);
  useShortcut(visible ? "mod+k" : null, () => void ouvrir());
  const raccourci = useShortcutHint("mod+k");

  useEffect(() => {
    if (visible) return auRepos(() => void chargerPalette().catch(() => {}));
  }, [visible, chargerPalette]);

  // Fenêtre ouverte palette en main : le champ prend le focus à l'ouverture (et le clavier du téléphone suit). Palette
  // introuvable (réseau coupé, page restée ouverte pendant une mise en ligne) : la page de recherche fait le même travail.
  async function ouvrir() {
    if (!Palette) {
      try {
        await chargerPalette();
      } catch (erreur) {
        console.error("[palette de recherche] chargement impossible", erreur);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- chargement complet voulu
        window.location.assign("/recherche");
        return;
      }
    }
    setOuvert(true);
  }

  return (
    <Dialog open={ouvert} onOpenChange={(o) => (o ? void ouvrir() : setOuvert(false))}>
      {apparence === "barre" ? (
        <DialogTrigger
          ref={declencheur}
          aria-label="Rechercher dans vos formations"
          aria-keyshortcuts={raccourci.ariaKeyshortcuts}
          render={
            <Button
              variant="outline"
              className={cn(
                "h-[30px] w-full justify-start gap-2 rounded-md px-2 text-[0.8125rem] font-normal text-ink-3 hover:translate-y-0 hover:text-ink-2 aria-expanded:text-ink-2 pointer-coarse:h-11",
                className,
              )}
            />
          }
        >
          <Search className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">Rechercher</span>
          <kbd className="rounded-chip border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-xs font-medium tracking-[0.02em] text-ink-3">
            {raccourci.text}
          </kbd>
        </DialogTrigger>
      ) : apparence === "onglet" ? (
        // Le nom accessible commence par le libellé visible (WCAG 2.5.3).
        <DialogTrigger ref={declencheur} aria-label="Rechercher dans vos formations" aria-keyshortcuts={raccourci.ariaKeyshortcuts} className={className}>
          <Loupe className="size-[22px]" />
          <span className="legende">Rechercher</span>
          {marque}
        </DialogTrigger>
      ) : (
        <DialogTrigger
          ref={declencheur}
          aria-label="Rechercher dans vos formations"
          aria-keyshortcuts={raccourci.ariaKeyshortcuts}
          render={<Button variant="ghost" size="icon" className={cn("size-11 text-ink", className)} />}
        >
          <Search className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
        </DialogTrigger>
      )}
      <DialogContent className="top-[max(12px,8dvh)] max-h-[min(640px,calc(100dvh-max(12px,8dvh)-12px))] w-[min(640px,calc(100%-24px))] translate-y-0 grid-rows-[minmax(0,1fr)] min-[880px]:top-[14dvh]">
        <DialogTitle className="sr-only">Rechercher dans vos formations</DialogTitle>
        <DialogDescription className="sr-only">
          Tapez au moins {LONGUEUR_MIN} caractères. Flèches pour choisir, Entrée pour ouvrir, Échap pour fermer.
        </DialogDescription>
        {/* Démontée à la fermeture : la palette repart vide à chaque ouverture. */}
        {ouvert && Palette ? <Palette fermer={() => setOuvert(false)} /> : null}
        {/* Croix au téléphone seulement (pas de touche Échap) ; après le champ dans le document, qui garde le focus d'ouverture. */}
        <DialogCloseIcon className="top-2.5 right-2.5 sm:hidden" />
      </DialogContent>
    </Dialog>
  );
}
