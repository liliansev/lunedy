"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BoutonTerminer, BoutonTerminerEtContinuer } from "@/components/lecon/bouton-terminer";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { Button, buttonVariants } from "@/components/ui/button";
import { TOUCHES_LECON } from "@/lib/raccourcis-navigation";

// Actions d'une leçon : « Terminer et continuer », puis « Terminée » et « Leçon suivante ». Un seul jeu par écran :
// - leçon vidéo : au bout de la ligne des onglets, sous le lecteur (compact) ;
// - leçon sans vidéo (texte, check-list, quiz) : au pied du contenu, là où l'on arrive après l'avoir lu ou fait.
// Plus de « Précédente » ni de rangée d'actions en haut (2026-11-13) : le programme, Maj+P et Maj+N y suffisent.

export type ProprietesActions = {
  leconId: string;
  terminee: boolean;
  terminable: boolean;
  lienSuivante: string | null;
  // Leçons dans l'ordre : la suivante n'attend que celle-ci (lien actif une fois celle-ci faite), ou attend une autre
  // leçon, nommée avec son lien
  apresCelleCi?: boolean;
  suivanteBloqueePar?: { titre: string; href: string } | null;
  suivanteOuvreLe: string | null;
  lienProgramme: string | null;
};

// Leçon à terminer à la main (vidéo, texte) : « Terminer et continuer » seul, en principal au pied d'une leçon (48 px)
// comme sous la scène (`compact`, 40 px ; à contour jusqu'au 2026-12-10, il se perdait sous la vidéo). Une fois faite : « Terminée » (bascule,
// pour revenir en arrière) et « Leçon suivante ». `suivante="si-terminee"` (quiz, check-list : la leçon se valide par
// son contenu) : « Leçon suivante » reste éteint avec « Terminez cette leçon pour continuer » tant qu'elle n'est pas
// faite, puis passe en principal, dans la même image que le programme (SuiviLecons). Suivante dans un module pas encore
// ouvert : bouton désactivé et date d'ouverture ; suivante qui attend une autre leçon : celle-ci est nommée, avec son
// lien. Dernière leçon : « Marquer comme terminée » en principal tant qu'elle n'est pas faite, puis « Revenir au
// programme » (2026-11-13). Pendant l'écran de fin du lecteur (`data-fin-video`, groupe `page-lecon` posé sur <main>),
// « Leçon suivante » s'éteint : la carte de fin porte seule la suite.
export function ActionsLecon({
  leconId,
  terminee,
  terminable,
  lienSuivante,
  apresCelleCi = false,
  suivanteBloqueePar = null,
  suivanteOuvreLe,
  lienProgramme,
  compact = false,
  suivante = "principale",
}: ProprietesActions & { compact?: boolean; suivante?: "principale" | "si-terminee" }) {
  const suivi = useSuiviLecons();
  const faite = suivi ? suivi.estTerminee(leconId, terminee) : terminee;
  const taille = compact ? "default" : "lg";
  // Sous la scène aussi, l'action de la leçon est le bouton anthracite (2026-12-10 : à contour, elle se perdait).
  const principal = suivante === "si-terminee" && !faite ? "outline" : "default";
  const derniere = !lienSuivante && !suivanteOuvreLe && !suivanteBloqueePar && Boolean(lienProgramme);
  const enAttente = (texte: ReactNode) => (
    <>
      <Button variant={principal} size={taille} disabled>
        Leçon suivante
        <ArrowRight strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <span className="texte-meta ml-1 text-ink-3">{texte}</span>
    </>
  );
  // Leçon à terminer à la main, avec une suite : une seule action tant qu'elle n'est pas faite (revue du 2026-12-04, A2).
  // Leçons dans l'ordre : rien d'autre. Parcours libre (ou administration) : « Passer » reste possible, discret.
  if (terminable && lienSuivante && !faite) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <BoutonTerminerEtContinuer
          leconId={leconId}
          terminee={terminee}
          lienSuivante={lienSuivante}
          size={taille}
          variant="default"
          celebrer={!compact}
        />
        {apresCelleCi ? null : (
          <Link href={lienSuivante} className={buttonVariants({ variant: "ghost", size: taille })}>
            Passer
          </Link>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {terminable ? <BoutonTerminer leconId={leconId} terminee={terminee} size={taille} principal={derniere && !compact} /> : null}
      {lienSuivante && apresCelleCi && !faite ? (
        enAttente("Terminez cette leçon pour continuer")
      ) : lienSuivante ? (
        <span className="contents group-has-[[data-fin-video]]/page-lecon:hidden">
          <AvecRaccourci libelle="Leçon suivante" touches={TOUCHES_LECON.suivante}>
            <Link href={lienSuivante} className={buttonVariants({ variant: principal, size: taille })}>
              Leçon suivante
              <ArrowRight strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </AvecRaccourci>
        </span>
      ) : suivanteBloqueePar ? (
        enAttente(
          <>
            Terminez d’abord{" "}
            <Link href={suivanteBloqueePar.href} className="font-medium text-ink underline decoration-primary/35 underline-offset-3 hover:decoration-primary">
              {suivanteBloqueePar.titre}
            </Link>
          </>,
        )
      ) : suivanteOuvreLe ? (
        enAttente(`S’ouvre le ${suivanteOuvreLe}`)
      ) : lienProgramme ? (
        <Link href={lienProgramme} className={buttonVariants({ variant: faite && !compact ? "default" : "outline", size: taille })}>
          Revenir au programme
        </Link>
      ) : null}
    </div>
  );
}

// Pied des actions, sous le contenu d'une leçon sans vidéo, à la mesure de la leçon.
export function PiedActions({ children }: { children: ReactNode }) {
  return <div className="mt-2 max-w-lecon border-t border-line pt-5">{children}</div>;
}
