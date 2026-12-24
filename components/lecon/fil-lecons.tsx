"use client";

import { Check, ChevronDown, Flag, Lock } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef } from "react";
import { RetenirTypes } from "@/components/lecon/format-scene";
import { useSuiviLecons, appliquerBascules } from "@/components/lecon/suivi-lecons";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { TitreEmoji } from "@/components/titre-emoji";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { formaterMinutes } from "@/lib/duree";
import type { LeconDuFil, ModuleDuFil } from "@/lib/formation";
import { FINE, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Le fil : modules repliables (accordéon), puis leçons sur une colonne de nœuds de 22 px reliés par un fil de 2 px,
// plein quand la leçon est faite. `leconActive` est la leçon ouverte (aria-current) ; `leconSuivante`, sur la page de
// formation, la prochaine à suivre. Seul le module de l'une ou de l'autre est déplié à l'arrivée. Dans une page de
// leçon (SuiviLecons), une leçon marquée terminée bascule ici tout de suite et son fil se colore. `surScene` :
// programme de la bande sombre de la leçon, dans un parent `.dark` : lignes plus serrées, nœuds de 20 px, leçons
// décalées sous leur module et reliées par un fil (2026-12-06), leçon ouverte sur un voile avec un trait d'accent
// (LigneLeconScene).
export function FilLecons({
  slugFormation,
  modules: modulesServeur,
  leconActive,
  leconSuivante,
  surScene = false,
}: {
  slugFormation: string;
  modules: ModuleDuFil[];
  leconActive?: string;
  leconSuivante?: string;
  surScene?: boolean;
}) {
  const suivi = useSuiviLecons();
  const modules = appliquerBascules(modulesServeur, suivi?.bascules);
  const repere = leconActive ?? leconSuivante;
  const moduleOuvert = modules.length === 1 ? modules[0]?.id : modules.find((m) => m.lecons.some((l) => l.slug === repere))?.id;
  // Numéro devant le titre seulement si aucun titre n'en porte déjà un (« Chapitre 7 : … », « Module 1 - … »).
  const numeroter = !modules.some((m) => m.numeroDansTitre);
  const racine = useRef<HTMLDivElement>(null);
  // Le squelette d'une leçon ouverte depuis ce programme prend le format de sa scène (vidéo ou affiche).
  const types = useMemo(
    () => modulesServeur.flatMap((m) => m.lecons.map((l) => [`/formations/${slugFormation}/${l.slug}`, l.type] as const)),
    [modulesServeur, slugFormation],
  );

  // À l'arrivée sur une leçon, le panneau (s'il défile seul) se place sur elle, sans faire défiler la page : l'en-tête de
  // son module en haut quand le module tient jusqu'à elle (aucune ligne coupée), sinon la leçon au milieu (NOUVEAU-E-3).
  useLayoutEffect(() => {
    if (!leconActive) return;
    const ligne = racine.current?.querySelector<HTMLElement>("[aria-current=page]");
    let conteneur = ligne?.parentElement ?? null;
    while (conteneur && !(conteneur.scrollHeight > conteneur.clientHeight && /auto|scroll/.test(getComputedStyle(conteneur).overflowY))) {
      conteneur = conteneur.parentElement;
    }
    if (!ligne || !conteneur || conteneur === document.scrollingElement || conteneur === document.body) return;
    const haut = conteneur.getBoundingClientRect().top;
    const bloc = ligne.closest<HTMLElement>("[data-module]")?.getBoundingClientRect();
    const lecon = ligne.getBoundingClientRect();
    if (bloc && lecon.bottom - bloc.top <= conteneur.clientHeight) conteneur.scrollTop += bloc.top - haut;
    else conteneur.scrollTop += lecon.top - haut - conteneur.clientHeight / 2 + lecon.height / 2;
  }, [leconActive]);

  return (
    <div ref={racine} className="grid">
      <RetenirTypes lecons={types} />
      {/* Plusieurs modules peuvent rester ouverts ; une recherche dans la page trouve les leçons d'un module fermé. */}
      <Accordion multiple hiddenUntilFound defaultValue={moduleOuvert ? [moduleOuvert] : []}>
        {modules.map((module) => (
          <AccordionItem key={module.id} value={module.id} data-module="" className={surScene ? "border-canvas-line" : undefined}>
            {/* Titre de niveau 2 : le programme suit le h1 de la leçon, sans titre au-dessus (2026-11-13). Sur la scène, il
                reste collé en haut pendant qu'on fait défiler ses leçons (2026-12-06), sur le fond du programme
                (`--fond-programme`, posé par ProgrammeLecon). */}
            <AccordionHeader niveau={2} className={surScene ? "sticky top-0 z-10 bg-(--fond-programme)" : undefined}>
              {surScene ? (
                <EnteteModuleScene module={module} numeroter={numeroter} />
              ) : (
                <AccordionTrigger className="grid grid-cols-[minmax(0,1fr)_auto_18px] gap-2.5 px-5 py-3.5">
                  <span className="min-w-0">
                    <span className="block text-[0.9375rem] leading-[1.35] font-semibold">
                      {numeroter && !module.optionnel ? `${module.numero}. ` : null}
                      {typographie(module.titre)}
                    </span>
                    <span className="mt-[3px] flex items-center gap-1.5 text-[0.6875rem] font-medium tracking-[0.02em] text-ink-3">
                      {module.ouvreLeCourt ? (
                        <>
                          <Lock className="size-3" strokeWidth={1.75} aria-hidden="true" />
                          S’ouvre le {module.ouvreLeCourt}
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true">
                            {module.optionnel ? `Bonus facultatif${INSECABLE}· ` : null}
                            {module.faites}/{module.comptees}
                            {module.dureeSecondes ? `${INSECABLE}· ${formaterMinutes(module.dureeSecondes)}` : null}
                          </span>
                          <span className="sr-only">
                            {module.optionnel ? "Bonus facultatif, " : null}
                            {module.faites} leçon{module.faites > 1 ? "s" : ""} faite{module.faites > 1 ? "s" : ""} sur {module.comptees}
                            {module.dureeSecondes ? `, environ ${formaterMinutes(module.dureeSecondes)}` : null}
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  {module.termine ? <span className="legende text-ink-3">Terminé</span> : <span />}
                  <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </AccordionTrigger>
              )}
            </AccordionHeader>
            <AccordionPanel>
              <ol className={cn("grid pb-2.5", surScene ? "pt-0" : "pt-0.5")}>
                {module.lecons.map((lecon, i) => (
                  <LigneLecon
                    key={lecon.id}
                    lecon={lecon}
                    href={`/formations/${slugFormation}/${lecon.slug}`}
                    ouverte={lecon.slug === leconActive}
                    suivante={!leconActive && lecon.slug === leconSuivante}
                    premiere={i === 0}
                    derniere={i === module.lecons.length - 1}
                    precedenteFaite={i > 0 && module.lecons[i - 1]?.etat === "terminee"}
                    ouvreLe={module.ouvreLeCourt}
                    surScene={surScene}
                  />
                ))}
              </ol>
            </AccordionPanel>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

// Titre d'un module sur la scène : 16 px 600 en encre pleine, quand ses leçons parlent en 14,5 px, poids normal, en gris
// (2026-12-06 ; avant, 14,5 px des deux côtés, seule la graisse les distinguait).
const TITRE_MODULE_SCENE = "min-w-0 text-[1rem] leading-[1.3] font-semibold tracking-[-0.01em]";

// En-tête d'un module dans la bande sombre : titre 16 px 600, compte « 2/5 » à droite, coché une fois le module fini («
// ✓ 3/3 », la même forme que la page de la formation, 2026-11-13 ; avant, « Terminé » sans compte), chevron ; cadenas
// et date quand il n'est pas encore ouvert. Déplié, un filet le sépare de ses leçons : collé en haut, elles passent
// dessous sans s'y mêler.
function EnteteModuleScene({ module, numeroter }: { module: ModuleDuFil; numeroter: boolean }) {
  return (
    <AccordionTrigger className="grid grid-cols-[minmax(0,1fr)_auto_16px] gap-2.5 px-[18px] py-3 text-on-canvas hover:bg-on-canvas/5 aria-expanded:border-b aria-expanded:border-canvas-line dark:hover:bg-on-canvas/9 active:bg-on-canvas/5 dark:active:bg-on-canvas/9">
      {numeroter && !module.optionnel ? (
        <span className={TITRE_MODULE_SCENE}>
          {module.numero}. {typographie(module.titre)}
        </span>
      ) : (
        <TitreEmoji titre={module.titre} className={TITRE_MODULE_SCENE} />
      )}
      {module.ouvreLeCourt ? (
        <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-on-canvas-2">
          <Lock className="size-3" strokeWidth={1.75} aria-hidden="true" />
          {module.ouvreLeCourt}
          <span className="sr-only">, s’ouvre le {module.ouvreLeCourt}</span>
        </span>
      ) : (
        <span className="flex items-center gap-1 text-xs text-on-canvas-2 tabular-nums">
          {module.optionnel ? <span aria-hidden="true">Bonus{INSECABLE}·</span> : null}
          {module.termine ? <Check className="size-3" strokeWidth={2.5} aria-hidden="true" /> : null}
          <span aria-hidden="true">
            {module.faites}/{module.comptees}
          </span>
          <span className="sr-only">
            {module.optionnel ? ", bonus facultatif" : null}
            {module.termine
              ? ", terminé"
              : `, ${module.faites} leçon${module.faites > 1 ? "s" : ""} faite${module.faites > 1 ? "s" : ""} sur ${module.comptees}`}
          </span>
        </span>
      )}
      <ChevronDown data-chevron className="size-4 text-on-canvas-2" strokeWidth={1.75} aria-hidden="true" />
    </AccordionTrigger>
  );
}

// Pourquoi une leçon éteinte ne s'ouvre pas encore : la même phrase à l'info-bulle (`raisonFermee`) et, en minuscule
// après une virgule, aux lecteurs d'écran (`raisonLue`).
function raisonDeFermeture(lecon: LeconDuFil, ouvreLe: string | null) {
  const raisonFermee = lecon.bloqueePar ? `S’ouvre une fois «${FINE}${lecon.bloqueePar.titre}${FINE}» terminée` : ouvreLe ? `S’ouvre le ${ouvreLe}` : null;
  return { raisonFermee, raisonLue: raisonFermee ? `, s${raisonFermee.slice(1)}` : "" };
}

function LigneLecon({
  lecon,
  href,
  ouverte,
  suivante,
  premiere,
  derniere,
  precedenteFaite,
  ouvreLe,
  surScene,
}: {
  lecon: LeconDuFil;
  href: string;
  ouverte: boolean;
  suivante: boolean;
  premiere: boolean;
  derniere: boolean;
  precedenteFaite: boolean;
  ouvreLe: string | null;
  surScene: boolean;
}) {
  if (surScene) {
    return (
      <LigneLeconScene
        lecon={lecon}
        href={href}
        ouverte={ouverte}
        ouvreLe={ouvreLe}
        premiere={premiere}
        derniere={derniere}
        precedenteFaite={precedenteFaite}
      />
    );
  }
  const jalon = lecon.type === "JALON";
  const faite = lecon.etat === "terminee";
  const courante = ouverte || suivante;
  const Icone = ICONE_TYPE[lecon.type];
  const etat = jalon ? (faite ? "atteint" : "à atteindre") : faite ? "terminée" : lecon.etat === "en_cours" ? "en cours" : "à faire";
  const ligne =
    "relative grid grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-3 px-5 py-2 text-sm leading-[1.4] pointer-coarse:min-h-11 pointer-coarse:items-center";
  // Une seule forme de durée dans les listes (revue du 2026-12-04, A5) : la minute arrondie (« 8 min », « 1 h 05 »), pour
  // une vidéo comme pour un texte ; les secondes restent au lecteur.
  const duree = (
    <span className="pt-0.5 text-xs text-ink-3 tabular-nums pointer-coarse:pt-0">{formaterMinutes(lecon.dureeSecondes ?? lecon.dureeEstimee ?? null)}</span>
  );
  const { raisonFermee, raisonLue } = raisonDeFermeture(lecon, ouvreLe);

  return (
    <li className="relative">
      {lecon.verrouillee ? (
        // Module pas encore ouvert, ou leçon précédente à terminer : la ligne reste un lien, éteint (revue du 2026-12-04,
        // B7, comme sur la page de la formation) ; la page de la leçon dit quand elle s'ouvre.
        <Link
          href={href}
          title={raisonFermee ?? undefined}
          aria-current={ouverte ? "page" : undefined}
          className={cn(
            ligne,
            "anneau-dedans text-ink-3 transition-colors hover:bg-hover active:bg-hover",
            ouverte && "bg-surface-2 font-semibold text-ink-2 hover:bg-surface-2",
          )}
        >
          <span
            className={cn(
              "relative z-10 -mt-px grid size-[22px] place-items-center border-[1.5px] border-line bg-surface-2 text-ink-3",
              jalon ? "rounded-full" : "rounded-noeud",
            )}
          >
            {lecon.bloqueePar ? (
              jalon ? (
                <Flag className="size-3" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Icone className="size-3" strokeWidth={1.75} aria-hidden="true" />
              )
            ) : (
              <Lock className="size-3" strokeWidth={1.75} aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0">
            {typographie(lecon.titre)}
            <span className="sr-only">
              , {LIBELLE_TYPE[lecon.type].toLowerCase()}, pas encore ouverte{raisonLue}
            </span>
          </span>
          {duree}
        </Link>
      ) : (
        <Link
          href={href}
          aria-current={ouverte ? "page" : undefined}
          className={cn(
            ligne,
            "anneau-dedans transition-colors hover:bg-hover active:bg-hover",
            courante && "bg-marque-voile font-semibold hover:bg-marque-voile",
          )}
        >
          <span
            className={cn(
              "relative z-10 -mt-px grid size-[22px] place-items-center border-[1.5px] border-control-line bg-surface text-ink-3 transition-[background-color,border-color,color,box-shadow] duree-controle",
              jalon ? "rounded-full" : "rounded-noeud",
              // La leçon ouverte garde son halo ; terminée, elle montre sa coche comme les autres (une leçon faite a
              // toujours l'air faite, revue du 2026-12-04).
              courante && "shadow-[0_0_0_3px_var(--focus-ring)]",
              faite
                ? "border-canvas-accent bg-canvas-accent text-on-canvas-accent"
                : (courante || lecon.etat === "en_cours") && "border-2 border-canvas-accent text-canvas-accent",
            )}
          >
            {jalon ? (
              <Flag className="size-3" strokeWidth={faite ? 2.25 : 1.75} aria-hidden="true" />
            ) : faite ? (
              <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
            ) : courante ? (
              <span className="size-2 rounded-[3px] bg-canvas-accent" aria-hidden="true" />
            ) : lecon.type !== "VIDEO" ? (
              <Icone className="size-3" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
          </span>
          <span className="min-w-0">
            <span className={cn("block", jalon && "font-semibold")}>{typographie(lecon.titre)}</span>
            <span className="sr-only">
              , {LIBELLE_TYPE[lecon.type].toLowerCase()}, {etat}
            </span>
            {suivante ? <span className="legende mt-0.5 block text-accent-text">{lecon.etat === "en_cours" ? "À reprendre" : "Prochaine leçon"}</span> : null}
            {lecon.brouillon ? (
              <span className="mt-1 block">
                <Badge variant="neutre">Brouillon</Badge>
              </span>
            ) : null}
          </span>
          {duree}
        </Link>
      )}
      {!derniere ? (
        // Le fil vers la leçon suivante : rail au repos, puis la part faite (encre, ou jaune sur la scène) qui descend quand la leçon est faite.
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[34px] -bottom-[6px] left-[30px] z-[1] w-0.5 overflow-hidden rounded-full bg-wire-idle"
        >
          <span
            className={cn(
              "block size-full origin-top bg-wire transition-transform duree-progression",
              faite && !lecon.verrouillee ? "scale-y-100" : "scale-y-0",
            )}
          />
        </span>
      ) : null}
    </li>
  );
}

// Ligne de leçon dans la bande sombre : nœud de 20 px aux coins de 6 px (rond pour le jalon), vide à venir, cerclé
// d'accent commencé. Repris le 2026-12-06 pour que la leçon ouverte soit le point le plus fort du programme : faite,
// une coche d'accent sur un fond teinté (avant, un carré plein, plus voyant que la leçon ouverte) ; ouverte, le voile,
// un trait d'accent au bord gauche et le nœud cerclé à point plein ; pas encore ouverte, un nœud en pointillé (l'icône
// du type, qui ne se lit plus comme un bouton de lecture) et un texte éteint. Un emoji en tête du titre prend sa case :
// la deuxième ligne reprend sous le texte. Le même jour, pour distinguer module et leçon : les leçons se décalent de 12
// px sous le titre de leur module et leurs nœuds se posent sur un fil qui part de l'en-tête (`RailLecon`), comme le
// programme en fil de la page de la formation. Le nœud se cale sur la première ligne du titre, au doigt aussi (lignes
// de 44 px), pour que le fil reste droit. Leçon ouverte sur la scène : voile, trait d'accent de 2 px au bord gauche («
// vous êtes ici », lisible même quand la ligne défile vite), texte en demi-gras.
const OUVERTE = "bg-marque-voile font-semibold shadow-[inset_2px_0_0_var(--canvas-accent)] hover:bg-marque-voile";

function LigneLeconScene({
  lecon,
  href,
  ouverte,
  ouvreLe,
  premiere,
  derniere,
  precedenteFaite,
}: {
  lecon: LeconDuFil;
  href: string;
  ouverte: boolean;
  ouvreLe: string | null;
  premiere: boolean;
  derniere: boolean;
  precedenteFaite: boolean;
}) {
  const jalon = lecon.type === "JALON";
  const faite = lecon.etat === "terminee";
  const Icone = ICONE_TYPE[lecon.type];
  const etat = jalon ? (faite ? "atteint" : "à atteindre") : faite ? "terminée" : lecon.etat === "en_cours" ? "en cours" : "à faire";
  const ligne =
    "relative grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-3 py-[9px] pr-[18px] pl-[30px] text-[0.90625rem] leading-[1.35] pointer-coarse:min-h-11 pointer-coarse:py-3";
  const noeud = cn("relative -mt-px grid size-5 place-items-center border-[1.5px] [&_svg]:size-3", jalon ? "rounded-full" : "rounded-chip");
  const duree = <span className="pt-px text-xs text-on-canvas-2 tabular-nums">{formaterMinutes(lecon.dureeSecondes ?? lecon.dureeEstimee ?? null)}</span>;
  const rail = <RailLecon premiere={premiere} derniere={derniere} avantFait={precedenteFaite} apresFait={faite} />;

  if (lecon.verrouillee) {
    const { raisonFermee, raisonLue } = raisonDeFermeture(lecon, ouvreLe);
    return (
      <li className="relative">
        <Link
          href={href}
          title={raisonFermee ?? undefined}
          aria-current={ouverte ? "page" : undefined}
          className={cn(
            ligne,
            "anneau-dedans text-on-canvas-2/80 transition-colors hover:bg-on-canvas/5 dark:hover:bg-on-canvas/9 active:bg-on-canvas/5 dark:active:bg-on-canvas/9",
            ouverte && cn(OUVERTE, "text-on-canvas-2"),
          )}
        >
          <span className={cn(noeud, "border-dashed border-canvas-buffer text-on-canvas-2/70")}>
            {lecon.bloqueePar ? (
              jalon ? (
                <Flag strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Icone strokeWidth={1.75} aria-hidden="true" />
              )
            ) : (
              <Lock strokeWidth={1.75} aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0">
            <TitreEmoji titre={lecon.titre} />
            <span className="sr-only">
              , {LIBELLE_TYPE[lecon.type].toLowerCase()}, pas encore ouverte{raisonLue}
            </span>
          </span>
          {duree}
        </Link>
        {rail}
      </li>
    );
  }

  return (
    <li className="relative">
      <Link
        href={href}
        aria-current={ouverte ? "page" : undefined}
        className={cn(
          ligne,
          "anneau-dedans text-on-canvas-2 transition-colors hover:bg-on-canvas/5 dark:hover:bg-on-canvas/9 hover:text-on-canvas active:bg-on-canvas/5 dark:active:bg-on-canvas/9",
          ouverte && cn(OUVERTE, "text-on-canvas"),
        )}
      >
        <span
          className={cn(
            noeud,
            "transition-[background-color,border-color,color] duree-controle",
            ouverte
              ? "border-2 border-canvas-accent text-canvas-accent"
              : faite
                ? "border-transparent bg-canvas-accent/14 text-canvas-accent-trait dark:bg-canvas-accent/24"
                : lecon.etat === "en_cours"
                  ? "border-canvas-accent text-on-canvas-2"
                  : "border-canvas-buffer text-on-canvas-2",
          )}
        >
          {jalon ? (
            <Flag strokeWidth={faite ? 2.25 : 1.75} aria-hidden="true" />
          ) : ouverte ? (
            // Leçon ouverte : un point plein dans un contour, « vous êtes ici »
            <span className="size-2 rounded-[3px] bg-canvas-accent" aria-hidden="true" />
          ) : faite ? (
            <Check strokeWidth={3} aria-hidden="true" />
          ) : lecon.type !== "VIDEO" && !ouverte ? (
            <Icone strokeWidth={1.75} aria-hidden="true" />
          ) : null}
        </span>
        <span className="min-w-0">
          <TitreEmoji titre={lecon.titre} />
          <span className="sr-only">
            , {LIBELLE_TYPE[lecon.type].toLowerCase()}, {etat}
          </span>
          {lecon.brouillon ? (
            <span className="mt-1 block">
              <Badge variant="neutre">Brouillon</Badge>
            </span>
          ) : null}
        </span>
        {duree}
      </Link>
      {rail}
    </li>
  );
}

// Fil des leçons sur la scène : deux traits de 2 px dans la colonne des nœuds (centre à 40 px), chacun à 3 px du nœud.
// Au-dessus, depuis le haut de la ligne (le filet de l'en-tête pour la première leçon) ; au-dessous, jusqu'au bas de la
// ligne, où la suivante le reprend. Le trait qui suit une leçon faite passe à l'accent : la part parcourue se lit d'un
// coup d'œil. Haut du nœud : 8 px au pointeur fin, 11 px au doigt.
function RailLecon({ premiere, derniere, avantFait, apresFait }: { premiere: boolean; derniere: boolean; avantFait: boolean; apresFait: boolean }) {
  const trait = "pointer-events-none absolute left-[39px] w-0.5 transition-colors duree-progression";
  const repos = "bg-canvas-buffer/70";
  const fait = "bg-canvas-accent/70";
  return (
    <>
      <span aria-hidden="true" className={cn(trait, "top-0 h-[5px] pointer-coarse:h-2", !premiere && avantFait ? fait : repos)} />
      {derniere ? null : <span aria-hidden="true" className={cn(trait, "top-[31px] bottom-0 pointer-coarse:top-[34px]", apresFait ? fait : repos)} />}
    </>
  );
}

export { ICONE_TYPE, LIBELLE_TYPE };
