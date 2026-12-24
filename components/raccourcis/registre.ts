"use client";

import { useEffect } from "react";
import { registerShortcut, shortcuts, useShortcut, type UseShortcutOptions } from "@ui-sdk/react/shortcuts";
import { type Combinaison, estDansLecteur, estSequence, etapes } from "@/lib/raccourcis";

// Raccourcis du projet, posés sur les raccourcis partagés de UI SDK (`shortcuts`). Un écran déclare d'ordinaire les
// siens avec useShortcut, et une `description` pour l'aide « ? » (groupe « Cette page »). useRaccourci, ci-dessous,
// sert quand il faut en plus :
// - une séquence de deux touches (« g a » : G puis A dans la seconde et demie), que UI SDK ne connaît pas ;
// - un autre groupe de l'aide que « Cette page » ;
// - une touche servie aussi quand le focus est dans le lecteur vidéo (`dansLecteur`) : sinon elle se tait là, le
//   lecteur ayant ses touches (k, j, l, f, m, chiffres…) ;
// - un raccourci servi ailleurs (prop `shortcut` d'un déclencheur, palette ⌘K) mais à lister dans l'aide : action `null`.
// Le reste vient de UI SDK : rien dans un champ de saisie pour une touche sans ⌘, Ctrl ou Alt (`allowInInput` pour
// passer outre), rien quand une fenêtre modale est ouverte (sauf `layer`), la dernière déclaration d'une même touche
// répond.

export const GROUPES = ["Général", "Aller à", "Leçon", "Cette page"];
export const GROUPE_PAR_DEFAUT = "Cette page";
const DELAI_SEQUENCE_MS = 1500;

// ——— Fiches de l'aide : ce que `shortcuts.list()` ne dit pas (groupe, séquences, raccourcis servis ailleurs)

type Fiche = { touches: Combinaison; description: string; groupe: string; listeSeulement: boolean };
const fiches = new Set<Fiche>();

export type EntreeAide = { touches: Combinaison; description: string; groupe: string };

// Les raccourcis à montrer dans l'aide, dans l'ordre de leur déclaration : ceux que UI SDK servirait maintenant (une
// fenêtre modale ouverte les tait : lire la liste avant d'ouvrir l'aide), plus les séquences et ceux servis ailleurs,
// déclarés par useRaccourci. Un raccourci sans description (déclencheur d'une fenêtre, région des toasts) n'y est pas.
export function raccourcisDeLAide(): EntreeAide[] {
  const entrees = new Map<string, EntreeAide>();
  const cle = (touches: string, description: string) => `${touches}\u0000${description}`;
  const ficheDe = (touches: string, description: string) => [...fiches].findLast((f) => f.touches === touches && f.description === description);
  for (const r of shortcuts.list()) {
    if (!r.description) continue;
    // Seconde touche d'une séquence (dite par sa fiche, plus bas)
    if ([...fiches].some((f) => estSequence(f.touches) && etapes(f.touches).at(-1) === r.keys && f.description === r.description)) continue;
    const fiche = ficheDe(r.keys, r.description);
    entrees.set(cle(r.keys, r.description), { touches: r.keys, description: r.description, groupe: fiche?.groupe ?? GROUPE_PAR_DEFAUT });
  }
  for (const f of fiches) {
    if (!f.listeSeulement && !estSequence(f.touches)) continue;
    if (!entrees.has(cle(f.touches, f.description))) entrees.set(cle(f.touches, f.description), { touches: f.touches, description: f.description, groupe: f.groupe });
  }
  return [...entrees.values()];
}

// ——— Séquences

// Les deux dernières touches pressées (hors modificateurs), relevées avant tout autre écouteur : à l'import du module,
// en capture sur window, donc avant celui de UI SDK, qui ne s'installe qu'à la première déclaration.
let precedente: KeyboardEvent | null = null;
let courante: KeyboardEvent | null = null;
const MODIFICATEURS = new Set(["Shift", "Meta", "Control", "Alt", "AltGraph", "CapsLock", "Fn", "OS"]);
if (typeof window !== "undefined") {
  window.addEventListener(
    "keydown",
    (e) => {
      if (MODIFICATEURS.has(e.key) || e.repeat) return;
      precedente = courante;
      courante = e;
    },
    { capture: true },
  );
}

let armement: { premiere: string; evenement: KeyboardEvent; t: number } | null = null;
const premieres = new Map<string, { nombre: number; retirer: () => void }>();

// La première touche d'une séquence, déclarée une fois quel que soit le nombre de séquences qui la partagent.
function declarerPremiere(touche: string) {
  const deja = premieres.get(touche);
  if (deja) deja.nombre += 1;
  else
    premieres.set(touche, {
      nombre: 1,
      retirer: registerShortcut(touche, (evenement) => {
        armement = { premiere: touche, evenement, t: performance.now() };
      }),
    });
  return () => {
    const entree = premieres.get(touche);
    if (!entree) return;
    entree.nombre -= 1;
    if (entree.nombre > 0) return;
    entree.retirer();
    premieres.delete(touche);
  };
}

// La touche pressée suit-elle juste la première de la séquence, dans le délai ?
const suitLaPremiere = (premiere: string) =>
  armement !== null &&
  armement.premiere === premiere &&
  precedente === armement.evenement &&
  courante !== armement.evenement &&
  performance.now() - armement.t <= DELAI_SEQUENCE_MS;

// ——— Déclaration

export type OptionsRaccourci = Omit<UseShortcutOptions, "description"> & {
  // Ce que fait le raccourci, tel que l'aide « ? » le dit
  description: string;
  // Groupe de l'aide (GROUPES) ; « Cette page » par défaut
  groupe?: string;
  // Vrai : servi aussi quand le focus est dans le lecteur vidéo (touche que le lecteur n'emploie pas)
  dansLecteur?: boolean;
  // Faux : rien n'est déclaré (lien absent, lecture seule…)
  actif?: boolean;
};

// Déclare un raccourci tant que le composant est monté ; l'action la plus récente est appelée. `action` à `null` :
// raccourci servi ailleurs, seulement listé dans l'aide. Ex. :
//   useRaccourci("g a", () => router.push("/"), { description: "Accueil", groupe: "Aller à" });
export function useRaccourci(
  touches: Combinaison,
  action: ((evenement: KeyboardEvent) => void) | null,
  { description, groupe = GROUPE_PAR_DEFAUT, dansLecteur = false, actif = true, when, ...options }: OptionsRaccourci,
) {
  const liste = etapes(touches);
  const sequence = liste.length > 1;
  const premiere = liste[0] ?? "";
  const derniere = liste.at(-1) ?? "";
  const servi = actif && action !== null;

  useShortcut(servi ? derniere : null, (evenement) => action?.(evenement), {
    ...options,
    description,
    when: () => (!sequence || suitLaPremiere(premiere)) && (dansLecteur || !estDansLecteur(document.activeElement)) && (when?.() ?? true),
  });

  useEffect(() => {
    if (!servi || !sequence) return;
    return declarerPremiere(premiere);
  }, [servi, sequence, premiere]);

  const listeSeulement = action === null;
  useEffect(() => {
    if (!actif) return;
    const fiche: Fiche = { touches, description, groupe, listeSeulement };
    fiches.add(fiche);
    return () => {
      fiches.delete(fiche);
    };
  }, [actif, touches, description, groupe, listeSeulement]);
}
