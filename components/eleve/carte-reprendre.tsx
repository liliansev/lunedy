import { ArrowRight, ChevronRight, Lock, Play } from "lucide-react";
import Link from "next/link";
import { insecable, pluriel, suite } from "@/components/eleve/format";
import { Mesure } from "@/components/eleve/mesure";
import { RetenirTypes } from "@/components/lecon/format-scene";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { sceneClasses } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import type { Reprise } from "@/lib/catalogue";
import { formaterDuree, formaterMinutes } from "@/lib/duree";
import { guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Ce que la reprise propose : lien, libellé du bouton, nom accessible, moment et durée de la vidéo.
function actionDeReprise({ lecon, formation, mode }: Reprise) {
  const video = lecon.type === "VIDEO";
  const duree = lecon.dureeVideo;
  const position = mode === "en_cours" && video ? lecon.positionSecondes : 0;
  const moment = position ? formaterDuree(position) : null;
  // « Commencer la leçon » seulement pour la toute première de la formation : dès qu'une leçon est faite, l'élève
  // continue (revue du 2026-12-04, B9).
  const libelle =
    mode === "en_cours"
      ? lecon.type === "TEXTE"
        ? "Reprendre la lecture"
        : moment
          ? `Reprendre à ${moment}`
          : "Reprendre la leçon"
      : formation.terminees > 0
        ? "Continuer"
        : "Commencer la leçon";
  return {
    href: `/formations/${formation.slug}/${lecon.slug}`,
    libelle,
    nom: `${libelle}, ${guillemets(lecon.titre)}`,
    video,
    duree: video ? (duree && position < duree ? duree : null) : lecon.dureeEstimee,
  };
}

// Repères communs à l’accueil et au programme. Seul le bouton donne le point de reprise exact.
function RepereLecon({ reprise }: { reprise: Reprise }) {
  const { lecon } = reprise;
  const duree = formaterMinutes(actionDeReprise(reprise).duree);
  const mesure = duree ? insecable(`${duree}${lecon.type === "TEXTE" ? " de lecture" : ""}`) : LIBELLE_TYPE[lecon.type];
  return (
    <p className="texte-meta text-on-canvas-2">
      <Mesure texte={suite(insecable(lecon.libelleModule), insecable(`Leçon ${lecon.rang} sur ${lecon.sur}`), mesure)} />
    </p>
  );
}

function BoutonReprendre({ reprise, className }: { reprise: Reprise; className?: string }) {
  const { href, libelle, nom, video } = actionDeReprise(reprise);
  return (
    <Link href={href} aria-label={nom} className={cn(buttonVariants({ variant: "jaune", size: "lg" }), className)}>
      {video ? <Play data-icon="inline-start" className="fill-current" strokeWidth={1.75} aria-hidden="true" /> : null}
      {libelle}
      {video ? null : <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />}
    </Link>
  );
}

// Sur le programme, l’action reste explicite même si la leçon est loin dans la liste.
export function RepriseProgramme({ reprise }: { reprise: Reprise }) {
  return (
    <div className="dark reliure flex w-full min-w-0 flex-col gap-4 rounded-panneau bg-canvas p-4 text-on-canvas @min-[660px]:flex-row @min-[660px]:items-center @min-[660px]:justify-between @min-[660px]:px-6">
      <div className="grid min-w-0 gap-1">
        <p className="titre-section break-words">{reprise.lecon.titre}</p>
        <RepereLecon reprise={reprise} />
      </div>
      <BoutonReprendre reprise={reprise} className="shrink-0" />
    </div>
  );
}

// Accueil d'un stagiaire qui a une démarche à faire : la couverture lui revient, la leçon tient en une carte claire.
export function RepriseSobre({ reprise }: { reprise: Reprise }) {
  const { href, libelle, nom } = actionDeReprise(reprise);
  const { lecon, formation } = reprise;
  return (
    <section
      aria-labelledby="titre-reprise"
      className={cn(cardVariants(), "flex flex-col gap-3 p-4 @min-[560px]:flex-row @min-[560px]:items-center @min-[560px]:justify-between @min-[560px]:px-5")}
    >
      <div className="grid min-w-0 gap-0.5">
        <p className="texte-meta truncate font-medium text-ink-2">{formation.titre}</p>
        <h2 id="titre-reprise" className="titre-carte text-pretty break-words">
          {lecon.titre}
        </h2>
        <p className="texte-meta text-ink-3">
          <Mesure texte={suite(insecable(lecon.libelleModule), insecable(`Leçon ${lecon.rang} sur ${lecon.sur}`))} />
        </p>
      </div>
      <Link href={href} aria-label={nom} className={cn(buttonVariants({ variant: "outline" }), "flex-none self-start @min-[560px]:self-center")}>
        {libelle}
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function CarteReprendre({ reprise, className }: { reprise: Reprise; className?: string }) {
  const { lecon, formation, aSuivre } = reprise;
  const valeur = formation.totalLecons ? Math.round((formation.terminees / formation.totalLecons) * 100) : 0;
  const reste = formaterMinutes(formation.resteSecondes);
  const ensuite = aSuivre.filter((l) => !l.courante).slice(0, 2);
  return (
    <section aria-labelledby="titre-reprise" className={cn(sceneClasses({ coins: "affiche", filet: true }), className)}>
      <div className="grid @min-[760px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="dark reliure flex min-w-0 flex-col items-start justify-center gap-5 bg-canvas p-5 @min-[520px]:p-carte">
          <div className="grid w-full gap-2">
            <h2 id="titre-reprise" lang="fr" className="titre-page text-balance break-words text-on-canvas">
              {lecon.titre}
            </h2>
            <RepereLecon reprise={reprise} />
          </div>
          <BoutonReprendre reprise={reprise} className="w-full @min-[480px]:w-auto" />
        </div>
        <div className="grid min-w-0 content-center gap-3 border-t border-canvas-line bg-surface p-5 @min-[520px]:px-carte @min-[760px]:border-t-0 @min-[760px]:border-l">
          <Link href={`/formations/${formation.slug}`} className="group/lien flex min-h-11 min-w-0 items-center gap-2.5 rounded-sm">
            <PastilleFormation titre={formation.titre} motTitre={formation.motTitre} couleur={formation.couleur ?? null} />
            <span className="min-w-0 flex-1 font-semibold break-words">{formation.titre}</span>
            <span className="texte-meta inline-flex items-center gap-1 font-medium text-accent-text group-hover/lien:underline">
              Programme <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </Link>
          <div className="grid gap-2">
            <div className="texte-meta flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-on-canvas-2">
              <span>
                <Mesure
                  texte={
                    formation.terminees
                      ? insecable(`${pluriel(formation.terminees, "leçon")} sur ${formation.totalLecons}`)
                      : pluriel(formation.totalLecons, "leçon")
                  }
                />
              </span>
              {reste ? (
                <span>
                  <Mesure texte={insecable(`${formation.terminees ? "Reste " : ""}${reste}`)} />
                </span>
              ) : null}
            </div>
            {formation.terminees ? (
              <Progress value={valeur} aria-label={`Progression de la formation ${formation.titre}`}>
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
            ) : null}
          </div>
          {ensuite.length ? (
            <div className="grid gap-1 border-t border-line pt-3">
              <h3 className="texte-meta font-medium text-ink">À suivre</h3>
              <ol>
                {ensuite.map((l) => {
                  // Cadenas réservé à l'ouverture différée, comme dans le programme : une leçon qui attend seulement la
                  // précédente garde l'icône de son type, éteinte.
                  const Icone = l.ouvertureDifferee ? Lock : ICONE_TYPE[l.type];
                  const duree = formaterMinutes(l.duree);
                  const contenu = (
                    <>
                      <Icone className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{l.titre}</span>
                      {duree ? <span className="flex-none tabular-nums">{insecable(duree)}</span> : null}
                      <span className="sr-only">
                        , {LIBELLE_TYPE[l.type]}
                        {l.verrouillee ? ", leçon verrouillée" : ""}
                      </span>
                    </>
                  );
                  const ligne = "texte-meta flex min-w-0 items-center gap-2.5";
                  return (
                    <li key={l.slug}>
                      {l.verrouillee ? (
                        <span className={cn(ligne, "min-h-7 text-ink-3")}>{contenu}</span>
                      ) : (
                        <Link
                          href={`/formations/${formation.slug}/${l.slug}`}
                          className={cn(ligne, "min-h-11 rounded-sm text-ink-2 hover:text-accent-text hover:underline")}
                        >
                          {contenu}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </div>
      </div>
      {/* Le squelette de la leçon ouverte d'ici prend le format de sa scène (vidéo ou affiche). */}
      <RetenirTypes lecons={aSuivre.map((l) => [`/formations/${formation.slug}/${l.slug}`, l.type] as const)} />
    </section>
  );
}
