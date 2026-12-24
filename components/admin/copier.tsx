"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Copie une valeur (adresse e-mail, clé de tag). Un seul retour, sur place : la coche verte (1,6 s), annoncée aux
// lecteurs d'écran par une région polie invisible ; un toast seulement si la copie échoue (G-14).
// `className` : dans une ligne de tableau, le bouton n'apparaît qu'au survol sur ordinateur (toujours au doigt).
// Dessin de 26 px à la souris ; au doigt, 40 px (zone de 44 px) : deux boutons côte à côte (copier, ouvrir) ne se
// disputent plus le même toucher. Pour un voisin maison, gardez au moins 4 px d'écart (gap-1).
export function BoutonCopier({
  valeur,
  libelle,
  confirmation = "Adresse copiée.",
  className,
}: {
  valeur: string;
  libelle: string;
  confirmation?: string;
  className?: string;
}) {
  const [copie, setCopie] = useState(false);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={libelle}
        className={cn("size-[26px] pointer-coarse:size-10", copie ? "text-success opacity-100" : "text-ink-3", className)}
        onClick={() => {
          const echec = (erreur?: unknown) => {
            if (erreur) console.error("[copie]", erreur);
            toast.error("La copie a échoué. Sélectionnez le texte à la main.");
          };
          // Hors contexte sécurisé (adresse http autre que localhost), le presse-papiers n'existe pas.
          if (!navigator.clipboard) return echec();
          navigator.clipboard.writeText(valeur).then(() => {
            clearTimeout(minuterie.current);
            setCopie(true);
            minuterie.current = setTimeout(() => setCopie(false), 1600);
          }, echec);
        }}
      >
        {copie ? <Check className="size-3.5 pointer-coarse:size-4" strokeWidth={2.25} aria-hidden="true" /> : <Copy className="size-3.5 pointer-coarse:size-4" strokeWidth={1.75} aria-hidden="true" />}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copie ? confirmation : ""}
      </span>
    </>
  );
}
