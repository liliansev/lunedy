"use client";

import { ArrowRight, Check, Lock, Play, SkipBack, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { ICONE_TYPE } from "@/components/lecon/types-lecon";
import { annoncerLancement } from "@/components/lecteur/enchainement";
import { Button, buttonVariants } from "@/components/ui/button";
import type { TypeLecon } from "@/generated/prisma/enums";
import { FINE, INSECABLE } from "@/lib/typographie";

// Leçon qui suit, pour l'écran de fin : titre, adresse, durée lisible (« 4 min »), type (icône), date d'ouverture
// quand son module n'est pas encore ouvert (pas d'enchaînement alors).
export type SuiteLecon = { titre: string; href: string; ouvreLe?: string | null; duree?: string | null; type?: TypeLecon };

// Ce que la leçon qui s'achève vient de terminer : son module (« Module 1 terminé », compétences du jalon, « Module
// suivant ») ou la formation (« Formation terminée », retour à la formation). `cle` : mémoire de l'affichage, la
// célébration ne se montre qu'une fois.
export type Celebration = {
  cle: string;
  titre: string;
  competences: string[];
  suite: { libelle: string; href: string } | null;
  // Module suivant pas encore ouvert : sa date, et la suite mène au programme.
  ouvreLe?: string | null;
};

// Compte à rebours avant la leçon suivante : 8 s.
export const DECOMPTE_SECONDES = 8;
const DECOMPTE_MS = DECOMPTE_SECONDES * 1000;
// Page quittée pendant le compte (autre leçon ouverte, retour arrière) : au retour, il ne repart pas. Un effet rejoué
// aussitôt (mode strict de React) n'est pas un départ.
const ABSENCE_MS = 400;
const RAYON = 21;
// Petite scène (téléphone, image de 200 px de haut) : boutons de 32 px, pour que l'écran de fin tienne sur l'image.
const PETIT = "@max-[480px]/lecteur:h-8 @max-[480px]/lecteur:px-3.5 @max-[480px]/lecteur:text-[0.8125rem]";
// Boutons de la scène : icônes seules (« Revoir », « Annuler l'enchaînement »), même icône que « Revoir depuis le début »
// en haut du lecteur, libellé en infobulle et pour les lecteurs d'écran.
const PETIT_ICONE = "@max-[480px]/lecteur:size-8";
const REVOIR = "Revoir depuis le début";
const TOUR = 2 * Math.PI * RAYON;

// Célébration déjà montrée sur cet appareil (une seule fois par module ou formation). Stockage indisponible : la page
// s'en souvient tant qu'elle vit.
const memoire = new Set<string>();
const cleStockage = (cle: string) => `lecon:celebration:${cle}`;
export function dejaCelebre(cle: string) {
  if (memoire.has(cle)) return true;
  try {
    return localStorage.getItem(cleStockage(cle)) !== null;
  } catch {
    return false;
  }
}
export function noterCelebration(cle: string) {
  memoire.add(cle);
  try {
    localStorage.setItem(cleStockage(cle), new Date().toISOString());
  } catch {
    // Stockage indisponible : la mémoire de la page suffit.
  }
}

// Écran de fin du lecteur, posé sur la scène quand la vidéo s'achève. Dans l'ordre :
// - la leçon achève son module ou la formation (première fois) : la célébration, sobre ;
// - une leçon suivante ouverte : sa carte, avec le compte à rebours de 8 s dans un anneau (or foncé sur la scène claire,
//   jaune sur la sombre) si l'élève a gardé
//   l'enchaînement (« Mon compte »), « Lancer maintenant » et « Annuler » ; sans enchaînement ou après « Annuler » :
//   « Lancer maintenant » et « Revoir » ;
// - une suivante dans un module fermé : sa carte et sa date, sans enchaînement ;
// - dernière leçon : « Revenir au programme ».
// `refPrincipal` reçoit l'action principale (le lecteur y pose le focus si l'élève était dans le lecteur), `refRevoir`
// le bouton « Revoir » à défaut. Tant qu'il est là (`data-fin-video`), il porte seul la suite : la page éteint son
// « Leçon suivante » sous le lecteur (ActionsLecon, 2026-11-13 ; avant, la suite était dite trois fois).
// L'action principale est noire sur la scène claire, jaune sur la scène sombre (variante principale des boutons).
export function FinLecture({
  suivante,
  programme,
  enchainement,
  terminee,
  celebration,
  onRevoir,
  refPrincipal,
  refRevoir,
}: {
  suivante: SuiteLecon | null;
  programme?: string;
  enchainement: boolean;
  // La leçon est-elle vraiment terminée ? Sinon (vidéo ouverte au-delà de 90 % puis lue jusqu'au bout, ou annulée),
  // l'écran dit « Fin de la vidéo ».
  terminee: boolean;
  celebration: Celebration | null;
  onRevoir: () => void;
  refPrincipal: Ref<HTMLAnchorElement>;
  refRevoir: Ref<HTMLButtonElement>;
}) {
  const revoir = (
    <Button ref={refRevoir} variant="scene" size="icon" onClick={onRevoir} aria-label={REVOIR} title={REVOIR} className={PETIT_ICONE}>
      <SkipBack strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );

  return (
    <div data-fin-video="" className="absolute inset-0 grid animate-entree place-items-center overflow-y-auto p-4 @max-[480px]/lecteur:p-3">
      {celebration ? (
        <CelebrationFin celebration={celebration} refPrincipal={refPrincipal} revoir={revoir} programme={programme} />
      ) : suivante ? (
        <CarteSuivante suivante={suivante} programme={programme} enchainement={enchainement} refPrincipal={refPrincipal} revoir={revoir} />
      ) : (
        <div className="grid justify-items-center gap-3 text-center @max-[480px]/lecteur:gap-2">
          <PastilleFinie />
          <p className="titre-page titres-denses">{titreFin(terminee)}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {programme ? (
              <Link ref={refPrincipal} href={programme} className={buttonVariants({ className: PETIT })}>
                Revenir au programme
                <ArrowRight strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}
            {revoir}
          </div>
        </div>
      )}
    </div>
  );
}

function PastilleFinie() {
  return (
    <span
      className="grid size-14 flex-none place-items-center rounded-full bg-lecture text-on-lecture shadow-bouton-lecture @max-[480px]/lecteur:size-10"
      aria-hidden="true"
    >
      <Check className="size-6 @max-[480px]/lecteur:size-5" strokeWidth={2.25} />
    </span>
  );
}

// Carte « Leçon suivante » : anneau du compte à rebours (ou icône du type), titre de la suivante puis, dessous, « Leçon
// suivante » et sa durée, actions. Sans surtitre ni ligne « Leçon terminée » (2026-11-13) : le bouton « Terminée » sous
// le lecteur le dit, et les lecteurs d'écran l'entendent dans l'annonce de fin.
function CarteSuivante({
  suivante,
  programme,
  enchainement,
  refPrincipal,
  revoir,
}: {
  suivante: SuiteLecon;
  programme?: string;
  enchainement: boolean;
  refPrincipal: Ref<HTMLAnchorElement>;
  revoir: ReactNode;
}) {
  const router = useRouter();
  const fermee = Boolean(suivante.ouvreLe);
  const [decompte, setDecompte] = useState(enchainement && !fermee);
  const [restant, setRestant] = useState(DECOMPTE_SECONDES);
  const [annonce, setAnnonce] = useState("");
  const cercle = useRef<SVGCircleElement>(null);
  const carte = useRef<HTMLDivElement>(null);
  // « Annuler » disparaît sous le focus : il passe à « Lancer maintenant », qui reste.
  const refocaliser = useRef(false);
  useEffect(() => {
    if (!refocaliser.current) return;
    refocaliser.current = false;
    carte.current?.querySelector<HTMLElement>("a[href]")?.focus();
  });
  const ecoule = useRef(0);
  const quittee = useRef<number | null>(null);

  const lancer = useEffectEvent(() => {
    setDecompte(false);
    annoncerLancement(suivante.href);
    router.push(suivante.href);
  });

  // Le compte avance image par image (requestAnimationFrame) : il s'arrête de lui-même quand l'onglet est caché et
  // reprend où il en était, sans sauter. Sans animation demandée (prefers-reduced-motion), l'anneau se vide d'un cran
  // par seconde au lieu de glisser ; le chiffre et le lancement ne changent pas.
  useEffect(() => {
    if (!decompte) return;
    // Effet rejoué après un départ de la page : seule la première image le vérifie.
    let reprise = quittee.current;
    quittee.current = null;
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let precedente: number | null = null;
    let image = requestAnimationFrame(function avancer(t) {
      if (reprise !== null && t - reprise > ABSENCE_MS) {
        setDecompte(false);
        return;
      }
      reprise = null;
      if (precedente !== null) ecoule.current += Math.min(t - precedente, 100);
      precedente = t;
      const fait = Math.min(ecoule.current, DECOMPTE_MS);
      const part = (reduit ? Math.floor(fait / 1000) * 1000 : fait) / DECOMPTE_MS;
      cercle.current?.setAttribute("stroke-dashoffset", String(TOUR * part));
      setRestant(Math.max(1, Math.ceil((DECOMPTE_MS - fait) / 1000)));
      if (fait >= DECOMPTE_MS) return lancer();
      image = requestAnimationFrame(avancer);
    });
    return () => {
      cancelAnimationFrame(image);
      quittee.current = performance.now();
    };
  }, [decompte]);

  function annuler() {
    refocaliser.current = Boolean(carte.current?.contains(document.activeElement));
    setDecompte(false);
    setAnnonce("Enchaînement annulé.");
  }

  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && decompte) {
      e.stopPropagation();
      annuler();
    }
  }

  const Icone = suivante.type ? ICONE_TYPE[suivante.type] : Play;
  return (
    <div
      ref={carte}
      onKeyDown={surTouche}
      className="grid w-full max-w-[460px] gap-4 rounded-panneau border border-canvas-line bg-canvas-bas/70 p-5 text-left shadow-flottant @max-[480px]/lecteur:gap-2.5 @max-[480px]/lecteur:p-3"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5 @max-[480px]/lecteur:gap-3">
        {decompte ? (
          <span className="relative grid size-14 flex-none place-items-center @max-[480px]/lecteur:size-11" aria-hidden="true">
            <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90">
              <circle cx="24" cy="24" r={RAYON} fill="none" strokeWidth="3" className="stroke-on-canvas/16" />
              <circle
                ref={cercle}
                cx="24"
                cy="24"
                r={RAYON}
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={TOUR}
                strokeDashoffset={0}
                className="stroke-canvas-accent-trait"
              />
            </svg>
            <span className="text-lg font-semibold text-on-canvas tabular-nums @max-[480px]/lecteur:text-base">{restant}</span>
          </span>
        ) : (
          <span
            className="grid size-14 flex-none place-items-center rounded-tuile bg-on-canvas/8 dark:bg-on-canvas/13 text-on-canvas-2 @max-[480px]/lecteur:size-11 [&_svg]:size-5"
            aria-hidden="true"
          >
            {fermee ? <Lock strokeWidth={1.75} /> : <Icone strokeWidth={1.75} />}
          </span>
        )}
        <div className="grid min-w-0 gap-1">
          <p className="line-clamp-2 titre-carte leading-snug font-semibold text-on-canvas @max-[480px]/lecteur:text-[0.9375rem]">{suivante.titre}</p>
          <p className="texte-meta text-on-canvas-2">
            {fermee ? (
              `S’ouvre le ${suivante.ouvreLe}`
            ) : (
              <>
                Leçon suivante
                {suivante.duree ? (
                  <>
                    {" · "}
                    <span className="donnee">{suivante.duree}</span>
                  </>
                ) : null}
              </>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {fermee ? (
          programme ? (
            <Link ref={refPrincipal} href={programme} className={buttonVariants({ className: PETIT })}>
              Revenir au programme
            </Link>
          ) : null
        ) : (
          <Link
            ref={refPrincipal}
            href={suivante.href}
            onClick={() => {
              setDecompte(false);
              annoncerLancement(suivante.href);
            }}
            className={buttonVariants({ className: PETIT })}
          >
            <Play className="fill-current" strokeWidth={1.75} aria-hidden="true" />
            Lancer maintenant
          </Link>
        )}
        {decompte ? (
          <Button variant="scene" size="icon" onClick={annuler} aria-label="Annuler l’enchaînement" title="Annuler l’enchaînement" className={PETIT_ICONE}>
            <X strokeWidth={1.75} aria-hidden="true" />
          </Button>
        ) : (
          revoir
        )}
      </div>
      <p className="sr-only" role="status">
        {annonce}
      </p>
    </div>
  );
}

// Célébration de fin de module ou de formation : pastille jaune à coche noire, titre, compétences du jalon (cachées sur
// une petite scène, elles restent sur la page du jalon), puis la suite. Sans pastille « 4/4 leçons faites » (2026-11-13) :
// « Module 1 terminé » le dit.
function CelebrationFin({
  celebration,
  refPrincipal,
  revoir,
  programme,
}: {
  celebration: Celebration;
  refPrincipal: Ref<HTMLAnchorElement>;
  revoir: ReactNode;
  programme?: string;
}) {
  const suite = celebration.ouvreLe ? (programme ? { libelle: "Revenir au programme", href: programme } : null) : celebration.suite;
  const competences = celebration.competences.slice(0, 4);
  return (
    <div className="grid max-w-[560px] justify-items-center gap-3 text-center @max-[480px]/lecteur:gap-2">
      <PastilleFinie />
      <p className="titre-page titres-denses text-on-canvas">{celebration.titre}</p>
      {competences.length ? (
        <div className="mt-1 grid justify-items-center gap-2 @max-[560px]/lecteur:hidden">
          <p className="text-sm font-semibold text-on-canvas">Vous savez maintenant</p>
          <ul className="grid gap-1.5 text-left">
            {competences.map((c, i) => (
              <li key={i} className="grid grid-cols-[16px_minmax(0,1fr)] items-start gap-2 text-[0.9375rem] leading-snug text-on-canvas">
                <Check className="mt-[3px] size-4 text-canvas-accent-trait" strokeWidth={2.25} aria-hidden="true" />
                <span className="line-clamp-2">{c}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {celebration.ouvreLe ? <p className="texte-meta max-w-[40ch] text-on-canvas-2">Le module suivant s’ouvre le {celebration.ouvreLe}.</p> : null}
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {suite ? (
          <Link ref={refPrincipal} href={suite.href} className={buttonVariants({ className: PETIT })}>
            {suite.libelle}
            <ArrowRight strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
        {revoir}
      </div>
    </div>
  );
}

// Annonce faite aux lecteurs d'écran quand la vidéo s'achève (zone polie du lecteur), selon ce que l'écran de fin montre.
export function annonceDeFin(suivante: SuiteLecon | null, enchainement: boolean, celebration: Celebration | null, terminee: boolean) {
  const titre = titreFin(terminee);
  if (celebration) return `${titre}. ${celebration.titre}.`;
  if (suivante?.ouvreLe) return `${titre}. La leçon suivante s’ouvre le ${suivante.ouvreLe}.`;
  if (suivante && enchainement)
    return `${titre}. La leçon suivante, ${suivante.titre}, se lance dans ${DECOMPTE_SECONDES}${INSECABLE}secondes. Échap pour annuler.`;
  if (suivante) return `${titre}. Leçon suivante${FINE}: ${suivante.titre}.`;
  return `${titre}.`;
}

const titreFin = (terminee: boolean) => (terminee ? "Leçon terminée" : "Fin de la vidéo");
