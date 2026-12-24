"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { cn } from "@/lib/utils";

type Resultat = { ok: true; donnees: unknown } | { ok: false; erreur: string };

// Titre modifiable sur place : sans contour au repos, filet au survol, champ complet au focus. Toujours monté,
// enregistré en quittant le champ ou avec Entrée, Échap annule. Une zone de texte d'une ligne qui grandit avec le titre
// : un titre long passe à la ligne au lieu d'être coupé. Sous 16 px, l'appelant ajoute `pointer-coarse:text-base` : un
// champ reste à 16 px au doigt (pas de zoom d'iOS). `autoFocus` : monté à la demande (« Renommer » d'un menu), le champ
// prend le focus et sélectionne le titre ; `onFin` est appelé quand on le quitte (enregistré ou annulé).
export function TitreSurPlace({
  valeur,
  libelle,
  cle,
  enregistrer,
  className,
  id,
  autoFocus,
  onFin,
}: {
  valeur: string;
  libelle: string;
  // Ressource enregistrée (ex. « titre:<id> ») : une erreur reste signalée jusqu'au prochain enregistrement réussi
  cle: string;
  enregistrer: (titre: string) => Promise<Resultat>;
  className?: string;
  id?: string;
  autoFocus?: boolean;
  onFin?: () => void;
}) {
  const { suivre } = useEnregistrement();
  const champ = useRef<HTMLTextAreaElement>(null);
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const [optimiste, setOptimiste] = useState<string | null>(null);
  // La valeur enregistrée est revenue du serveur : l'affichage optimiste n'a plus lieu d'être.
  if (optimiste !== null && optimiste === valeur) setOptimiste(null);
  const affiche = brouillon ?? optimiste ?? valeur;

  // Après le menu qui l'a ouvert, qui rend d'abord le focus à son bouton : le champ le reprend à l'image suivante.
  useEffect(() => {
    if (!autoFocus) return;
    const image = requestAnimationFrame(() => {
      champ.current?.focus();
      champ.current?.select();
    });
    return () => cancelAnimationFrame(image);
  }, [autoFocus]);

  // Navigateurs sans `field-sizing: content` : la hauteur suit le texte à la main.
  useLayoutEffect(() => {
    const el = champ.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [affiche]);

  async function valider() {
    if (brouillon === null) return onFin?.();
    const titre = brouillon.replace(/\s+/g, " ").trim();
    setBrouillon(null);
    if (!titre || titre === (optimiste ?? valeur)) return onFin?.();
    setOptimiste(titre);
    const resultat = await suivre(() => enregistrer(titre), { cle });
    if (!resultat?.ok) setOptimiste(null);
    onFin?.();
  }

  return (
    <textarea
      ref={champ}
      id={id}
      rows={1}
      aria-label={libelle}
      value={affiche}
      maxLength={160}
      // Correcteur seulement pendant la saisie : au repos, 94 titres soulignés feraient du bruit.
      spellCheck={brouillon !== null}
      onFocus={() => setBrouillon(affiche)}
      // Un titre tient sur une ligne : un retour à la ligne collé devient une espace.
      onChange={(e) => setBrouillon(e.target.value.replace(/\n/g, " "))}
      onBlur={valider}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          setBrouillon(null);
          // Le blur qui suit ne doit rien enregistrer : le brouillon est déjà effacé.
          requestAnimationFrame(() => (e.target as HTMLTextAreaElement).blur());
        }
      }}
      className={cn(
        "-mx-2 block min-h-9 w-[calc(100%+1rem)] min-w-0 resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-2 py-[7px] leading-snug text-ink field-sizing-content transition-[border-color,box-shadow,background-color] duration-150 ease-fil outline-none hover:border-line focus:border-primary focus:bg-surface focus:shadow-[0_0_0_3px_var(--focus-ring)]",
        className,
      )}
    />
  );
}
