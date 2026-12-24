import { Check, ChevronDown, Flag, Lock } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { insecable, pluriel, suite } from "@/components/eleve/format";
import { Mesure } from "@/components/eleve/mesure";
import { RetenirTypes } from "@/components/lecon/format-scene";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { tempsRestant } from "@/lib/catalogue";
import { formaterDuree, formaterMinutes } from "@/lib/duree";
import type { LeconDuFil, ModuleDuFil } from "@/lib/formation";
import { FINE, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Une méta mono (« Vidéo · 4 min ») dite en phrase aux lecteurs d'écran : virgules à la place des points médians.
const enPhrase = (texte: string) => texte.replaceAll(`${INSECABLE}· `, ", ");

// Ce qu'il reste d'un module, en une ligne mono sous son titre (« 2/4 · reste 47 min · 1 atelier »), et la même chose
// en phrase pour les lecteurs d'écran. Module pas commencé : « 4 leçons · 48 min · 1 atelier » ; fini : « Terminé ·
// 3/3 · 6 min » ; pas encore ouvert : « S'ouvre le 15 nov. · 4 leçons ». Un module optionnel le dit en tête (« Bonus
// facultatif · 6 leçons · 52 min ») : l'élève peut le passer sans perdre la fin de la formation ni son attestation.
function resumeModule(module: ModuleDuFil) {
  const resume = resumeSansBonus(module);
  if (!module.optionnel) return resume;
  return { visible: suite(insecable("Bonus facultatif"), resume.visible), lu: `bonus facultatif, ${resume.lu}` };
}

function resumeSansBonus(module: ModuleDuFil) {
  const ateliers = module.lecons.filter((l) => l.type === "ATELIER" && l.etat !== "terminee").length;
  const atelier = ateliers ? pluriel(ateliers, "atelier") : null;
  const commence = module.lecons.some((l) => l.etat !== "a_venir");
  const total = formaterMinutes(module.dureeSecondes);
  const reste = formaterMinutes(tempsRestant(module.lecons));
  const faites = `${module.faites} leçon${module.faites > 1 ? "s" : ""} faite${module.faites > 1 ? "s" : ""} sur ${module.comptees}`;
  if (module.ouvreLeCourt) {
    return {
      visible: suite(insecable(`S’ouvre le ${module.ouvreLeCourt}`), pluriel(module.comptees, "leçon")),
      lu: `pas encore ouvert, s’ouvre le ${module.ouvreLeCourt}`,
    };
  }
  if (module.termine) {
    return { visible: `${module.faites}/${module.comptees}`, lu: `terminé, ${faites}` };
  }
  if (!commence) {
    return {
      visible: suite(pluriel(module.comptees, "leçon"), total),
      lu: enPhrase(suite(pluriel(module.comptees, "leçon"), total ? `environ ${total}` : null, atelier)),
    };
  }
  return {
    visible: suite(`${module.faites}/${module.comptees}`, reste ? insecable(`reste ${reste}`) : null),
    lu: [faites, reste ? `il reste environ ${reste}` : null, atelier ? `${atelier} à faire` : null].filter(Boolean).join(", "),
  };
}

// Programme de la page d'une formation (planche C, le fil) : modules repliables, puis leçons sur une colonne de nœuds de
// 22 px reliés par un fil de 2 px, plein quand la leçon est faite. Sous chaque titre, son type et sa durée (« Vidéo ·
// 4 min », « Atelier · 45 min · en correction ») ; sous chaque module, ce qu'il en reste. Un module fini propose
// « Revoir » (sa première leçon). La prochaine leçon (`leconSuivante`) garde son nœud courant, sans libellé : l'en-tête
// la dit déjà (une seule mention au premier écran). Seul son module est déplié à l'arrivée. `enCorrection` : slugs des
// ateliers rendus qui attendent le retour de l'équipe. `lectureSeule` : l'accès a pris fin (page de la formation), le
// programme se lit sans lien ni « Revoir » : leçons faites cochées, les autres à leur type, sans cadenas ; le module où l'élève
// s'était arrêté est déplié. En-tête d'un module : le titre à gauche, son avancée à droite ; dans un programme de moins
// de 480 px (requête de conteneur, 2026-11-19), le titre prend toute la largeur et l'avancée passe dessous, en méta.
export function ProgrammeFormation({
  slugFormation,
  modules,
  leconSuivante,
  enCorrection = new Set(),
  lectureSeule = false,
}: {
  slugFormation: string;
  modules: ModuleDuFil[];
  leconSuivante?: string;
  enCorrection?: ReadonlySet<string>;
  lectureSeule?: boolean;
}) {
  const moduleOuvert =
    modules.length === 1
      ? modules[0]?.id
      : lectureSeule
        ? (modules.find((m) => !m.termine && m.faites > 0) ?? modules.find((m) => !m.termine) ?? modules[0])?.id
        : modules.find((m) => m.lecons.some((l) => l.slug === leconSuivante))?.id;
  // Numéro devant le titre seulement si aucun titre n'en porte déjà un (« Chapitre 7 : … », « Module 1 - … »).
  const numeroter = !modules.some((m) => m.numeroDansTitre);
  // Le squelette d'une leçon ouverte d'ici prend le format de sa scène (vidéo ou affiche).
  const types = modules.flatMap((m) => m.lecons.map((l) => [`/formations/${slugFormation}/${l.slug}`, l.type] as const));

  return (
    <div className="@container/programme grid">
      <RetenirTypes lecons={types} />
      <Accordion multiple hiddenUntilFound defaultValue={moduleOuvert ? [moduleOuvert] : []}>
        {modules.map((module) => {
          const resume = resumeModule(module);
          // « Module 1 · Découverte » : le point médian reste au bout de la première ligne, jamais en tête de la seconde
          const titre = `${numeroter && !module.optionnel ? `${module.numero}. ` : ""}${module.titre.replace(/ ·/g, `${INSECABLE}·`)}`;
          return (
            <AccordionItem
              key={module.id}
              value={module.id}
              data-termine={module.lecons.every((l) => l.etat === "terminee") || undefined}
            >
              {/* Le titre seul nomme le bouton (et le titre de section) ; ce qu'il reste du module en est la description. */}
              <span id={`resume-module-${module.id}`} hidden>
                {resume.lu}
              </span>
              <AccordionHeader>
                <AccordionTrigger
                  aria-describedby={`resume-module-${module.id}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3.5 text-left hover:bg-hover active:bg-hover pointer-coarse:min-h-11 @min-[480px]/programme:grid-cols-[minmax(0,1fr)_auto_auto]"
                >
                  <span className="col-start-1 row-start-1 min-w-0 text-[0.9375rem] leading-[1.35] font-semibold">{titre}</span>
                  {/* Ce qu'il reste du module : les nombres et les durées en mono, les mots en Inter (2026-11-13). Sous le
                      titre dans un programme étroit, à sa droite sinon. */}
                  <span
                    className="col-start-1 row-start-2 flex items-center gap-1.5 text-xs text-ink-3 @min-[480px]/programme:col-start-2 @min-[480px]/programme:row-start-1"
                    aria-hidden="true"
                  >
                    {module.ouvreLeCourt ? <Lock className="size-3 flex-none" strokeWidth={1.75} /> : null}
                    {module.termine ? <Check className="size-3.5 text-success-text" strokeWidth={2.25} /> : null}
                    <span>
                      <Mesure texte={resume.visible} />
                    </span>
                  </span>
                  <ChevronDown
                    data-chevron
                    className="col-start-2 row-span-2 row-start-1 size-[18px] @min-[480px]/programme:col-start-3 @min-[480px]/programme:row-span-1"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel>
                <ol className="grid pt-0.5 pb-2.5">
                  {module.lecons.map((lecon, i) => (
                    <LigneLecon
                      key={lecon.id}
                      lecon={lecon}
                      href={`/formations/${slugFormation}/${lecon.slug}`}
                      suivante={lecon.slug === leconSuivante}
                      enCorrection={enCorrection.has(lecon.slug)}
                      derniere={i === module.lecons.length - 1}
                      ouvreLe={module.ouvreLeCourt}
                      lectureSeule={lectureSeule}
                    />
                  ))}
                </ol>
              </AccordionPanel>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}

// Ce qui se lit à droite d'une leçon (2026-11-13, une seule indication) : où l'élève s'est arrêté dans une vidéo
// commencée, sinon l'atelier en attente de retour, sinon la durée (en mono, The Counted Is Mono Rule). Le type se lit à
// l'icône du nœud ; `lu` dit tout en phrase pour les lecteurs d'écran.
function metaLecon(lecon: LeconDuFil, enCorrection: boolean) {
  const duree = formaterMinutes(lecon.dureeSecondes ?? lecon.dureeEstimee);
  const arret = lecon.type === "VIDEO" && lecon.etat === "en_cours" && lecon.positionSecondes ? formaterDuree(lecon.positionSecondes) : null;
  const mono = (texte: string) => <span className="tabular-nums">{texte}</span>;
  return {
    visible: arret ? <>arrêtée à {mono(arret)}</> : enCorrection ? "en correction" : duree ? mono(duree) : null,
    lu: [LIBELLE_TYPE[lecon.type].toLowerCase(), duree, arret ? `arrêtée à ${arret}` : null, enCorrection ? "en correction" : null].filter(Boolean).join(", "),
  };
}

function LigneLecon({
  lecon,
  href,
  suivante,
  enCorrection,
  derniere,
  ouvreLe,
  lectureSeule,
}: {
  lecon: LeconDuFil;
  href: string;
  suivante: boolean;
  enCorrection: boolean;
  derniere: boolean;
  ouvreLe: string | null;
  lectureSeule: boolean;
}) {
  const jalon = lecon.type === "JALON";
  const faite = lecon.etat === "terminee";
  const Icone = ICONE_TYPE[lecon.type];
  const etat = jalon ? (faite ? "atteint" : "à atteindre") : faite ? "terminée" : lecon.etat === "en_cours" ? "en cours" : "à faire";
  const ligne = "relative grid min-h-11 grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-3 px-5 py-2 text-sm leading-[1.4] @min-[480px]/programme:pointer-fine:min-h-0";
  const { visible: metaVisible, lu: metaLue } = metaLecon(lecon, enCorrection);
  const meta = (
    <span className="pt-px text-xs leading-[1.4rem] font-normal whitespace-nowrap text-ink-3" aria-hidden="true">
      {metaVisible}
    </span>
  );
  // Pourquoi une leçon éteinte ne s'ouvre pas encore : la même phrase à l'info-bulle et aux lecteurs d'écran.
  const raisonFermee = lecon.bloqueePar ? `S’ouvre une fois «${FINE}${lecon.bloqueePar.titre}${FINE}» terminée` : ouvreLe ? `S’ouvre le ${ouvreLe}` : null;

  return (
    <li className="relative" data-termine={faite || undefined}>
      {lectureSeule ? (
        // Accès terminé : la leçon se lit, sans lien ; faite, son nœud reste coché (la progression est conservée).
        <div className={cn(ligne, faite ? "text-ink" : "text-ink-2")}>
          <span
            className={cn(
              "relative z-10 mt-px grid size-[22px] place-items-center border-[1.5px]",
              jalon ? "rounded-full" : "rounded-noeud",
              faite ? "border-canvas-accent bg-canvas-accent text-on-canvas-accent" : "border-line bg-surface-2 text-ink-3",
            )}
          >
            {/* Faite : cochée. Sinon son type, comme dans le programme ouvert : pas un cadenas par ligne, la fermeture se dit
                une fois au-dessus du programme (2026-11-13). */}
            {faite ? (
              <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
            ) : jalon ? (
              <Flag className="size-3" strokeWidth={1.75} aria-hidden="true" />
            ) : lecon.type !== "VIDEO" ? (
              <Icone className="size-3" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
          </span>
          <span className="min-w-0">
            <span className="block">{lecon.titre}</span>
            <span className="sr-only">
              , {metaLue}, {faite ? (jalon ? "atteint" : "terminée") : "fermée"}
            </span>
          </span>
          {meta}
        </div>
      ) : lecon.verrouillee ? (
        // Module pas encore ouvert, ou leçon précédente à terminer d'abord (leçons dans l'ordre : l'icône du type reste,
        // le cadenas est réservé à la date). La ligne reste un lien, éteint (revue du 2026-12-04, A1 et B7) : la page de
        // la leçon dit quand elle s'ouvre et mène à celle qui la retient ; au survol, la même raison en info-bulle.
        <Link href={href} title={raisonFermee ?? undefined} className={cn(ligne, "anneau-dedans text-ink-3 transition-colors hover:bg-hover active:bg-hover")}>
          <span
            className={cn(
              "relative z-10 mt-px grid size-[22px] place-items-center border-[1.5px] border-line bg-surface-2 text-ink-3",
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
            <span className="block">{lecon.titre}</span>
            <span className="sr-only">
              , {LIBELLE_TYPE[lecon.type].toLowerCase()}, pas encore ouverte{raisonFermee ? `, s${raisonFermee.slice(1)}` : ""}
            </span>
          </span>
          {meta}
        </Link>
      ) : (
        <Link href={href} className={cn(ligne, "anneau-dedans transition-colors hover:bg-hover active:bg-hover", suivante && "rounded-md bg-marque-voile font-semibold")}>
          <span
            className={cn(
              "relative z-10 mt-px grid size-[22px] place-items-center border-[1.5px] border-control-line bg-surface text-ink-3 transition-[background-color,border-color,color,box-shadow] duree-controle",
              jalon ? "rounded-full" : "rounded-noeud",
              suivante
                ? "border-2 border-canvas-accent text-canvas-accent shadow-[0_0_0_3px_var(--focus-ring)]"
                : faite
                  ? "border-canvas-accent bg-canvas-accent text-on-canvas-accent"
                  : lecon.etat === "en_cours" && "border-2 border-canvas-accent text-canvas-accent",
            )}
          >
            {jalon ? (
              <Flag className="size-3" strokeWidth={faite && !suivante ? 2.25 : 1.75} aria-hidden="true" />
            ) : suivante ? (
              <span className="size-2 rounded-[3px] bg-canvas-accent" aria-hidden="true" />
            ) : faite ? (
              <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
            ) : lecon.type !== "VIDEO" ? (
              <Icone className="size-3" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
          </span>
          <span className="min-w-0">
            <span className="block">{lecon.titre}</span>
            <span className="sr-only">
              , {metaLue}, {etat}
              {suivante ? ", prochaine leçon" : ""}
            </span>
            {lecon.brouillon ? (
              <span className="mt-1 block">
                <Badge variant="neutre">Brouillon</Badge>
              </span>
            ) : null}
          </span>
          {meta}
        </Link>
      )}
      {!derniere ? (
        // Le fil vers la leçon suivante : rail au repos, puis la part faite qui descend quand la leçon est faite.
        <span
          aria-hidden="true"
          data-fil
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
