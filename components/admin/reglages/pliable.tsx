"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Réglages repliés sous un résumé : la page se lit d'un coup d'œil, on ouvre ce qu'on veut changer. Les champs restent
// montés une fois repliés (un formulaire les garde). Une ancre vers le bloc l'ouvre, une erreur dedans aussi (`force`).
function useOuverture(id: string, initial: boolean) {
  const [ouvert, setOuvert] = useState(initial);
  useEffect(() => {
    const surAncre = () => {
      if (decodeURIComponent(window.location.hash.slice(1)) === id) setOuvert(true);
    };
    surAncre();
    window.addEventListener("hashchange", surAncre);
    return () => window.removeEventListener("hashchange", surAncre);
  }, [id]);
  return [ouvert, setOuvert] as const;
}

type Props = { id: string; titre: string; resume?: ReactNode; force?: boolean; ouvertInitial?: boolean; children: ReactNode };

const BOUTON = "anneau-dedans flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left hover:bg-hover";

function Libelle({ titre, resume, ouvert }: { titre: string; resume?: ReactNode; ouvert: boolean }) {
  return (
    <>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-sm font-semibold text-ink">{titre}</span>
        {resume && !ouvert ? <span className="texte-meta truncate font-normal text-ink-3">{resume}</span> : null}
      </span>
      <ChevronDown className={cn("size-[18px] flex-none text-ink-3 transition-transform", ouvert && "rotate-180")} strokeWidth={1.75} aria-hidden="true" />
    </>
  );
}

// Un sujet dans une carte qui en porte plusieurs, replié à toutes les largeurs
export function LignePliable({ id, titre, resume, force = false, ouvertInitial = false, children }: Props) {
  const [choisi, setOuvert] = useOuverture(id, ouvertInitial);
  const ouvert = choisi || force;
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="scroll-mt-20 border-t border-line first:border-t-0">
      <h3 id={`${id}-titre`}>
        <button type="button" className={BOUTON} aria-expanded={ouvert} aria-controls={`${id}-contenu`} onClick={() => setOuvert(!ouvert)}>
          <Libelle titre={titre} resume={resume} ouvert={ouvert} />
        </button>
      </h3>
      <div id={`${id}-contenu`} hidden={!ouvert} className="px-4 pt-1 pb-5">
        {children}
      </div>
    </section>
  );
}

// Une section au gabarit des réglages : dès 860 px de contenu, titre à gauche et carte à droite, toujours ouverte ;
// avant, une carte repliée sous son titre et son résumé.
export function SectionPliable({ id, titre, resume, description, force = false, ouvertInitial = false, children }: Props & { description?: ReactNode }) {
  const [choisi, setOuvert] = useOuverture(id, ouvertInitial);
  const ouvert = choisi || force;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className={cn(
        cardVariants({ variant: "cadre" }),
        "scroll-mt-20 dark:border-line-strong @min-[860px]:grid @min-[860px]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @min-[860px]:gap-8 @min-[860px]:overflow-visible @min-[860px]:rounded-none @min-[860px]:border-0 @min-[860px]:bg-transparent",
      )}
    >
      <div className="grid content-start gap-1 @min-[860px]:pt-4">
        <h2 id={`${id}-titre`}>
          <button
            type="button"
            className={cn(BOUTON, "@min-[860px]:hidden")}
            aria-expanded={ouvert}
            aria-controls={`${id}-contenu`}
            onClick={() => setOuvert(!ouvert)}
          >
            <Libelle titre={titre} resume={resume} ouvert={ouvert} />
          </button>
          <span className="hidden titre-section @min-[860px]:block">{titre}</span>
        </h2>
        {description ? <p className="texte-meta hidden max-w-texte text-pretty text-ink-3 @min-[860px]:block">{description}</p> : null}
      </div>
      <div
        id={`${id}-contenu`}
        className={cn(
          "min-w-0 border-t border-line @min-[860px]:block @min-[860px]:overflow-clip @min-[860px]:rounded-panneau @min-[860px]:border @min-[860px]:bg-card @min-[860px]:dark:border-line-strong",
          !ouvert && "hidden",
        )}
      >
        {children}
      </div>
    </section>
  );
}
