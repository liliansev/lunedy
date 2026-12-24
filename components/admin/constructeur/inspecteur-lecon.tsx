"use client";

import { ExternalLink, ListVideo, PanelRightOpen, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { changerStatutLecon } from "@/app/(admin)/admin/formations/actions";
import { ControlePublication } from "@/components/admin/constructeur/controle-publication";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { useStatutOptimiste } from "@/components/admin/constructeur/entete-formation";
import { type LeconConstructeur, type ModuleConstruit, videoPrete } from "@/components/admin/constructeur/module-constructeur";
import { libelleOuverture } from "@/components/admin/constructeur/ouverture-module";
import { Button, buttonVariants } from "@/components/admin/controles";
import { LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { Lecteur } from "@/components/lecteur/lecteur";
import { monterEtLire } from "@/components/lecteur/monter-et-lire";
import { sceneClasses, SceneBoutonLecture } from "@/components/scene";
import { TitreEmoji } from "@/components/titre-emoji";
import type { StatutPublication } from "@/generated/prisma/enums";
import { formaterDuree } from "@/lib/duree";
import { moment } from "@/lib/temps";
import { enMinuscule, FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { indexChapitre } from "@/lib/validations/chapitres";

// Panneau de la leçon choisie (piste C du 2026-12-13, à droite de la liste dès 1 280 px d'écran) : ce qu'il faut voir
// sans ouvrir l'éditeur. La vidéo d'abord (le lecteur ne se monte qu'au clic, qui lance aussi la lecture : rien n'est
// chargé tant qu'on ne lit pas, et un seul clic suffit),
// la publication à deux positions, le contenu et l'ouverture, puis les chapitres : un clic lit la vidéo depuis le
// chapitre, le chapitre lu s'allume. « Modifier le chapitrage » ouvre la feuille ; l'éditeur et la page de l'élève en bas.
export function InspecteurLecon({
  formationId,
  formationSlug,
  lecon,
  module,
  numeroModule,
  rang,
  onFermer,
  onChapitrer,
}: {
  formationId: string;
  formationSlug: string;
  lecon: LeconConstructeur;
  module: ModuleConstruit;
  numeroModule: number;
  rang: number;
  onFermer: () => void;
  onChapitrer: () => void;
}) {
  const { suivre } = useEnregistrement();
  const [statut, setStatut] = useStatutOptimiste(lecon.statut);
  const [apercu, setApercu] = useState<{ depart: number } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [instant, setInstant] = useState<number | null>(null);
  const estVideo = lecon.type === "VIDEO";
  const prete = videoPrete(lecon);
  const chapitres = lecon.chapitres ?? [];
  const duree = formaterDuree(lecon.dureeSecondes);
  const ouverture = libelleOuverture(module.ouverture);
  const lienEditeur = `/admin/formations/${formationId}/lecons/${lecon.id}`;
  const idRaison = `raison-publication-${lecon.id}`;

  // Pendant la lecture : l'instant lu, pour allumer le chapitre en cours.
  useEffect(() => {
    if (!apercu) return;
    const minuterie = setInterval(() => setInstant(video.current?.currentTime ?? null), 500);
    return () => clearInterval(minuterie);
  }, [apercu]);
  const enCours = apercu && instant !== null ? indexChapitre(chapitres, instant) : -1;

  function lireDepuis(secondes: number) {
    const v = video.current;
    if (!apercu || !v) return monterEtLire(() => setApercu({ depart: secondes }), video);
    v.currentTime = secondes;
    v.play().catch(console.error);
  }

  async function publier(valeur: StatutPublication) {
    setStatut(valeur);
    const r = await suivre(() => changerStatutLecon({ id: lecon.id, statut: valeur }));
    if (!r?.ok) setStatut(null);
  }

  return (
    <div className="grid gap-4 p-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1">
        <p className="texte-meta text-ink-3">
          {LIBELLE_TYPE[lecon.type]} · leçon <span className="donnee">{rang}</span> du{" "}
          {module.optionnel ? (
            "bonus"
          ) : (
            <>
              module <span className="donnee">{numeroModule}</span>
            </>
          )}
        </p>
        <Button variant="ghost" size="icon-sm" className="-mt-1.5 -mr-1.5 row-span-2" aria-label="Fermer le panneau de la leçon" onClick={onFermer}>
          <X strokeWidth={1.75} aria-hidden="true" />
        </Button>
        <h2 className="text-base leading-snug font-semibold text-ink">
          <TitreEmoji titre={lecon.titre} />
        </h2>
      </header>

      {/* Vidéo : la scène et son bouton de lecture, le lecteur au clic. Sans vidéo, ce qui manque. */}
      {!estVideo ? null : prete && apercu ? (
        <Lecteur
          leconId={lecon.id}
          titre={lecon.titre}
          dureeSecondes={lecon.dureeSecondes}
          depart={apercu.depart}
          chapitres={chapitres}
          refVideo={video}
          lancer
          className="overflow-hidden rounded-xl"
        />
      ) : prete ? (
        <button
          type="button"
          onClick={() => lireDepuis(0)}
          aria-label={`Lire la vidéo${duree ? `, ${duree}` : ""}`}
          className={cn(sceneClasses(), "grid aspect-video w-full place-items-center")}
        >
          <SceneBoutonLecture decoratif className="size-[52px] [&_svg]:size-5" />
          {duree ? <span className="donnee absolute right-2.5 bottom-2 rounded-xs bg-canvas/75 px-1.5 text-xs text-on-canvas">{duree}</span> : null}
        </button>
      ) : (
        <Link
          href={lienEditeur}
          className="anneau grid aspect-video w-full place-items-center rounded-xl border border-dashed border-line-strong bg-surface-2 text-center transition-colors hover:border-ink-3"
        >
          <span className="grid gap-1 px-6">
            <span className="text-sm font-medium text-warn-text">Lien Vimeo à ajouter</span>
            <span className="texte-meta text-ink-3">Dans l’éditeur de la leçon</span>
          </span>
        </Link>
      )}

      <dl className="grid grid-cols-[96px_minmax(0,1fr)] items-baseline gap-x-3 gap-y-3 text-sm">
        <dt className="texte-meta self-center text-ink-3">Publication</dt>
        <dd className="grid justify-items-start gap-1">
          <ControlePublication
            statut={statut}
            onChange={(v) => void publier(v)}
            raison={lecon.aFaire}
            idRaison={idRaison}
            libelle={`Publication de la leçon ${rang}`}
          />
          {lecon.aFaire ? (
            <p id={idRaison} className="texte-meta text-warn-text">
              {statut === "PUBLIEE" ? `Publiée, mais ${enMinuscule(lecon.aFaire)}` : `À préparer${FINE}: ${enMinuscule(lecon.aFaire)}`}
            </p>
          ) : null}
        </dd>
        {estVideo ? (
          <>
            <dt className="texte-meta text-ink-3">Vidéo</dt>
            <dd className={cn("min-w-0", !prete && "text-warn-text")}>
              {prete ? (
                <>
                  {lecon.vimeoId ? "Vimeo" : "Ancienne copie, hors Vimeo"}
                  {duree ? (
                    <>
                      {" "}
                      · <span className="donnee">{duree}</span>
                    </>
                  ) : null}
                </>
              ) : (
                "Pas encore reliée"
              )}
            </dd>
          </>
        ) : (
          <>
            <dt className="texte-meta text-ink-3">Contenu</dt>
            <dd className={cn("min-w-0", lecon.aFaire ? "text-warn-text" : "text-ink")}>{lecon.aFaire ?? lecon.detail ?? "Complet"}</dd>
          </>
        )}
        <dt className="texte-meta text-ink-3">Ouverture</dt>
        <dd className="min-w-0 text-ink">{ouverture ?? "Dès l’accès"}</dd>
      </dl>

      {/* Chapitres de la vidéo : un clic lit depuis le chapitre ; la feuille pour les marquer ou les modifier. */}
      {prete ? (
        <section aria-labelledby={`chapitres-panneau-${lecon.id}`} className="grid gap-2 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id={`chapitres-panneau-${lecon.id}`} className="text-sm font-semibold text-ink">
              Chapitres <span className="donnee font-normal text-ink-3">{formaterNombre(chapitres.length)}</span>
            </h3>
            <Button variant="ghost" size="sm" className="-mr-2" onClick={onChapitrer}>
              {chapitres.length ? <ListVideo strokeWidth={1.75} aria-hidden="true" /> : <Plus strokeWidth={1.75} aria-hidden="true" />}
              {chapitres.length ? "Modifier le chapitrage" : "Chapitrer"}
            </Button>
          </div>
          {chapitres.length ? (
            <ol className="-mx-2 grid">
              {chapitres.map((c, i) => (
                <li key={`${c.debut}-${i}`}>
                  <button
                    type="button"
                    onClick={() => lireDepuis(c.debut)}
                    aria-current={i === enCours || undefined}
                    aria-label={`Lire à partir de ${moment(c.debut)}${FINE}: ${c.titre}`}
                    className="anneau-dedans grid w-full grid-cols-[52px_minmax(0,1fr)] items-baseline gap-x-2 rounded-md px-2 py-1.5 text-left text-sm text-ink-2 transition-colors hover:bg-hover hover:text-ink aria-[current]:bg-choisi aria-[current]:font-medium aria-[current]:text-ink"
                  >
                    <span className="donnee text-xs text-ink-3">{moment(c.debut)}</span>
                    <span className="min-w-0">{c.titre}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="texte-meta text-ink-3">Aucun chapitre. Marquez-les en regardant la vidéo.</p>
          )}
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Link href={lienEditeur} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <PanelRightOpen strokeWidth={1.75} aria-hidden="true" />
          Ouvrir l’éditeur
        </Link>
        <a href={`/formations/${formationSlug}/${lecon.slug}`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Voir côté élève
          <ExternalLink strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      </div>
    </div>
  );
}
