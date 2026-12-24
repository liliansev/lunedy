// Raccourcis clavier : écriture des combinaisons et dessin des touches. Le clavier lui-même (correspondance, champs de
// saisie, fenêtres modales, affichage de la plateforme) est servi par @ui-sdk/react/shortcuts ; le registre du projet
// (components/raccourcis/registre.ts) y ajoute les séquences, les groupes de l'aide et le lecteur vidéo.
//
// Écriture d'une combinaison, celle de UI SDK :
// - une touche : "t", "?", "1" ; avec modificateurs : "mod+k" (⌘ sur Mac, Ctrl ailleurs), "shift+n" ;
// - en plus, propre au projet : une séquence de deux touches séparées par une espace, "g a" (G puis A, dans la seconde
//   et demie), que seul useRaccourci comprend.

export type Combinaison = string;

// "g a" → ["g", "a"] ; "mod+k" → ["mod+k"]
export const etapes = (combinaison: Combinaison) => combinaison.trim().split(/\s+/);

export const estSequence = (combinaison: Combinaison) => etapes(combinaison).length > 1;

export function estMac() {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

const NOMS: Record<string, string> = { escape: "Échap", enter: "Entrée", arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→" };
const nomTouche = (touche: string) => NOMS[touche] ?? touche.toUpperCase();

// Les touches à dessiner, une par une et étape par étape, avec les noms français : "mod+shift+s" → [["⌘", "⇧", "S"]]
// sur Mac, [["Ctrl", "Maj", "S"]] ailleurs ; "g a" → [["G"], ["A"]] (affichée « G puis A »). Le texte d'un seul tenant
// pour la plateforme (⌘S, Ctrl+S) et `aria-keyshortcuts` viennent de useShortcutHint.
export function touchesAffichees(combinaison: Combinaison, mac: boolean): string[][] {
  return etapes(combinaison).map((etape) => {
    const parties = etape.split("+");
    // "+" seul (touche plus) : la dernière partie est vide
    const touche = (parties.at(-1) || "+").toLowerCase();
    const mods = parties.slice(0, -1).map((p) => p.toLowerCase());
    return [
      ...(mods.includes("mod") ? [mac ? "⌘" : "Ctrl"] : []),
      ...(mods.includes("alt") ? [mac ? "⌥" : "Alt"] : []),
      ...(mods.includes("shift") ? [mac ? "⇧" : "Maj"] : []),
      nomTouche(touche),
    ];
  });
}

// Le lecteur vidéo : sa section (qui porte la vidéo `video[data-lecteur]`) a ses propres touches quand elle a le focus
// (components/lecteur/lecteur.tsx).
export function estDansLecteur(element: Element | null) {
  if (!element) return false;
  const section = element.closest("section");
  return element.closest("video[data-lecteur]") !== null || Boolean(section?.querySelector(":scope video[data-lecteur]"));
}
