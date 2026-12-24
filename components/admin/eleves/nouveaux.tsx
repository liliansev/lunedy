"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

// Liste des élèves : ce qui vit côté navigateur entre deux rendus serveur. - les élèves qu'on vient de toucher («
// Donner un accès ») : leur ligne s'éclaire en voile jaune puis s'éteint (animation de 1,8 s) ; - l'élève dont on vient
// d'ouvrir la fiche : de retour à la liste, sa ligne reste sur voile jaune, comme celle dont le menu « … » est ouvert ;
// - la recherche en cours : la liste garde ses lignes, atténuées, au lieu d'un squelette à chaque frappe.
type Contexte = {
  nouveaux: ReadonlySet<string>;
  marquer: (ids: string[]) => void;
  enCours: boolean;
  demarrer: (action: () => void) => void;
};

const ContexteListe = createContext<Contexte | null>(null);
// Le temps du rendu serveur (router.refresh) puis de l'éclairage
const DUREE_ECLAIRAGE = 4_000;

export function FournisseurListeEleves({ children }: { children: ReactNode }) {
  const [nouveaux, setNouveaux] = useState<ReadonlySet<string>>(new Set());
  const [enCours, demarrerTransition] = useTransition();
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(minuterie.current), []);

  const marquer = useCallback((ids: string[]) => {
    clearTimeout(minuterie.current);
    setNouveaux(new Set(ids));
    minuterie.current = setTimeout(() => setNouveaux(new Set()), DUREE_ECLAIRAGE);
  }, []);

  return <ContexteListe.Provider value={{ nouveaux, marquer, enCours, demarrer: demarrerTransition }}>{children}</ContexteListe.Provider>;
}

// Hors de la liste (fiche élève), marquer ne fait rien et la recherche garde sa propre transition.
export function useListeEleves() {
  return useContext(ContexteListe);
}

export function useMarquerNouveaux() {
  return useContext(ContexteListe)?.marquer ?? (() => {});
}

// Ligne ou carte d'un élève : éclairée tant qu'il vient d'être touché (sans animation si l'utilisateur les réduit).
function useNouveau(id: string) {
  return useContext(ContexteListe)?.nouveaux.has(id) ?? false;
}

// Dernière fiche ouverte depuis la liste, gardée le temps de l'onglet (sessionStorage) pour la retrouver au retour.
const CLE_VUE = "admin:eleve-vu";
const abonnes = new Set<() => void>();
function lireVue() {
  try {
    return sessionStorage.getItem(CLE_VUE);
  } catch {
    return null;
  }
}
function noterVue(id: string) {
  try {
    sessionStorage.setItem(CLE_VUE, id);
  } catch {
    // Stockage refusé (navigation privée stricte) : la ligne ne sera simplement pas retrouvée.
  }
  abonnes.forEach((f) => f());
}
function useDerniereVue() {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    lireVue,
    () => null,
  );
}

export function LigneEleve({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const nouveau = useNouveau(id);
  const choisie = useDerniereVue() === id;
  return (
    <TableRow
      data-state={choisie ? "selected" : undefined}
      // Un clic sur le nom (le lien couvre la ligne) ouvre la fiche : la ligne est notée pour le retour.
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("a[href^='/admin/eleves/']")) noterVue(id);
      }}
      className={cn("has-aria-expanded:bg-choisi", className, nouveau && "animate-eclairer motion-reduce:animate-none motion-reduce:bg-jaune-voile")}
    >
      {children}
    </TableRow>
  );
}

// Carte sur papier : le voile passe par un calque (::before), sans découvrir le filet de la liste en s'éteignant.
export function CarteEleve({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const nouveau = useNouveau(id);
  const choisie = useDerniereVue() === id;
  return (
    <li
      data-state={choisie ? "selected" : undefined}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("a[href^='/admin/eleves/']")) noterVue(id);
      }}
      className={cn(
        className,
        choisie && "bg-choisi",
        nouveau &&
          "before:pointer-events-none before:absolute before:inset-0 before:animate-eclairer motion-reduce:before:animate-none motion-reduce:before:bg-jaune-voile",
      )}
    >
      {children}
    </li>
  );
}

// Résultats : atténués et annoncés occupés pendant une recherche, sans perdre leur place.
export function ZoneResultats({ children }: { children: ReactNode }) {
  const enCours = useContext(ContexteListe)?.enCours ?? false;
  return (
    <div aria-busy={enCours || undefined} className={cn("grid gap-5 transition-opacity duration-150 ease-fil", enCours && "opacity-60")}>
      {children}
    </div>
  );
}
