"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionsLecon, type ProprietesActions } from "@/components/lecon/actions-lecon";
import { celebrationDeFin } from "@/components/lecon/celebration";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { dejaCelebre, noterCelebration, type Celebration } from "@/components/lecteur/fin-lecture";
import { Scene } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Pied d'une leçon sans vidéo (texte, quiz, check-list), avec la célébration de fin de module ou de formation. Quand
// l'élève termine ici la leçon qui achève son module (bouton, quiz réussi, dernière case cochée), la carte prend la
// place des actions : pastille jaune, « Module 1 terminé », compétences du jalon, puis « Module suivant » (ou sa date
// d'ouverture, ou « Revenir à la formation »). Seul le bouton « Terminée » reste dessous, pour revenir en arrière ;
// annuler fait disparaître la carte. Même mémoire que le lecteur : une seule fois par module ou formation et par
// appareil, jamais si la leçon était déjà terminée à l'ouverture de la page. L'atelier la montre dans la carte de son
// livrable, à la place de « Leçon suivante », quand le dépôt achève le module (CelebrationDansCarte). Célébration à
// montrer pour cette leçon, ou null : la leçon vient d'être terminée sur cette page (bouton, quiz réussi, dernière case
// cochée, livrable déposé) et achève son module ou la formation, et l'appareil ne l'a jamais montrée. La mémoire
// (dejaCelebre) est lue une fois par clé, au premier rendu où la célébration existe, pour qu'elle ne disparaisse pas
// aussitôt notée ; annuler la leçon la retire.
export function useCelebrationDeFin(leconId: string, termineeInitiale: boolean, programme: string): Celebration | null {
  const suivi = useSuiviLecons();
  const [termineeAuChargement] = useState(termineeInitiale);
  const faite = suivi ? suivi.estTerminee(leconId, termineeInitiale) : termineeInitiale;
  const calculee = faite ? celebrationDeFin(suivi, leconId, termineeAuChargement, programme) : null;
  const [deja, setDeja] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!calculee || calculee.cle in deja) return;
    const vue = dejaCelebre(calculee.cle);
    if (!vue) noterCelebration(calculee.cle);
    // Synchronisation avec le stockage du navigateur, lu une seule fois par clé.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeja((avant) => ({ ...avant, [calculee.cle]: vue }));
  }, [calculee, deja]);

  return calculee && deja[calculee.cle] === false ? calculee : null;
}

// Contenu de la célébration : pastille nacrée à coche encre, titre, compétences du jalon (quatre au plus), date
// d'ouverture du module suivant, puis la suite en bouton jaune. `surScene` : sur la scène tramée (pied d'une leçon) ;
// sinon dans la carte du livrable d'un atelier, aux encres de la page (pas de carte dans la carte).
function ContenuCelebration({ celebration, programme, surScene }: { celebration: Celebration; programme: string; surScene: boolean }) {
  const suite = celebration.ouvreLe ? { libelle: "Revenir au programme", href: programme } : celebration.suite;
  const competences = celebration.competences.slice(0, 4);
  const encre = surScene ? "text-on-canvas" : "text-ink";
  return (
    <>
      <span className="grid size-12 place-items-center rounded-full bg-lecture text-on-lecture shadow-bouton-lecture" aria-hidden="true">
        <Check className="size-6" strokeWidth={2.25} />
      </span>
      <p className={cn("titre-section text-balance", encre)}>{celebration.titre}</p>
      {competences.length ? (
        <ul aria-label="Ce que vous savez faire maintenant" className="grid gap-1.5">
          {competences.map((c, i) => (
            <li key={i} className={cn("grid grid-cols-[16px_minmax(0,1fr)] items-start gap-2 text-[0.9375rem] leading-snug", encre)}>
              <Check className={cn("mt-[3px] size-4", surScene ? "text-canvas-accent-trait" : "text-ink")} strokeWidth={2.25} aria-hidden="true" />
              <span className="text-pretty">{typographie(c)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {celebration.ouvreLe ? (
        <p className={cn("texte-meta", surScene ? "text-on-canvas-2" : "text-ink-2")}>Le module suivant s’ouvre le {celebration.ouvreLe}.</p>
      ) : null}
      {suite ? (
        <Link href={suite.href} className={buttonVariants({ variant: "jaune", size: surScene ? "lg" : "default" })}>
          {suite.libelle}
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </>
  );
}

// Dans la carte du livrable d'un atelier, à la place de « Leçon suivante » (2026-11-13) : le dépôt valide la leçon, et
// s'il achève le module, la carte le dit et propose le module suivant.
export function CelebrationDansCarte({ celebration, programme }: { celebration: Celebration; programme: string }) {
  return (
    <div role="status" className="motion-safe:animate-entree grid justify-items-start gap-3 border-t border-line pt-4">
      <ContenuCelebration celebration={celebration} programme={programme} surScene={false} />
    </div>
  );
}

export function FinDeModule({ actions, suivante, programme }: { actions: ProprietesActions; suivante: "principale" | "si-terminee"; programme: string }) {
  const celebration = useCelebrationDeFin(actions.leconId, actions.terminee, programme);
  if (!celebration) return <ActionsLecon {...actions} suivante={suivante} />;
  return (
    <div className="grid gap-4">
      <Scene
        trame={14}
        coins="carte"
        reliure
        role="status"
        className="motion-safe:animate-entree grid justify-items-start gap-4 px-6 py-6 @min-[640px]/lecon:px-8 @min-[640px]/lecon:py-7"
      >
        <ContenuCelebration celebration={celebration} programme={programme} surScene />
      </Scene>
      {/* Le bouton « Terminée » seul, pour revenir en arrière : la suite est dans la carte. */}
      <ActionsLecon {...actions} lienSuivante={null} suivanteOuvreLe={null} lienProgramme={null} suivante={suivante} />
    </div>
  );
}
