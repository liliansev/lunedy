import { CalendarDays, Clock, MonitorPlay, Play, Radio, Video } from "lucide-react";
import Link from "next/link";
import { ThemesLive } from "@/components/eleve/espace-offre/themes-live";
import { pluriel } from "@/components/eleve/format";
import { RappelLive } from "@/components/eleve/rappel-live";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { bientot, heure, horaire, jourComplet } from "@/components/evenements/dates";
import { TuileDate } from "@/components/evenements/tuile-date";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import type { EspaceOffre, LiveEspace } from "@/lib/espace-offre";
import { FINE, guillemets, INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Présence d'un live commencé, en un point et un mot : présent (noté au clic sur « Rejoindre » ou coché par l'équipe),
// absent une fois le live terminé ; pendant le live, rien tant que l'élève n'a pas rejoint.
function Presence({ live }: { live: LiveEspace }) {
  if (live.present === null) return null;
  if (live.present) return <Etat ton="succes">Présent</Etat>;
  return live.etat === "passe" ? <Etat ton="neutre">Absent</Etat> : null;
}

// Un live de l'espace (même ligne que la page des lives) : tuile date, quand et titre, heure en mono et lieu, puis
// l'action de son état (« Rejoindre le live » dès que le lien s'ouvre, « Me rappeler » avant, la rediffusion après) et
// la présence quand le tag la suit. Sous un live à venir d'un tag à thèmes, « Proposer un thème » et les propositions
// de l'élève. L'ancre #live-<id> y mène depuis la page des lives.
function LigneLive({ live }: { live: LiveEspace }) {
  const passe = live.etat === "passe";
  const direct = live.etat === "direct";
  const rediffusion = passe && live.rediffusion && !live.rediffusion.ouvreLe ? live.rediffusion : null;
  return (
    <li id={`live-${live.id}`} className="grid scroll-mt-24 gap-3.5 border-t border-line px-ligne py-[18px] first:border-t-0">
      <div className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-5 gap-y-3 max-sm:grid-cols-[44px_minmax(0,1fr)] max-sm:gap-x-3 @min-[760px]:grid-cols-[60px_minmax(0,1fr)_auto]">
        <TuileDate date={live.debut} direct={direct} passe={passe} />
        <div className="grid min-w-0 gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {direct ? (
              <BadgeDirect />
            ) : passe ? null : bientot(live.debut) === "Aujourd’hui" ? (
              <Badge variant="default">Aujourd’hui</Badge>
            ) : (
              <span className="surtitre">{bientot(live.debut)}</span>
            )}
          </div>
          <h3 className={cn("titre-carte", passe ? "text-ink-2" : "text-ink")}>{live.titre}</h3>
          <div className="texte-meta flex flex-wrap gap-x-3.5 gap-y-1 text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{jourComplet(live.debut)}, </span>
              <span className={cn("donnee font-semibold", passe ? "text-ink-2" : "text-ink")}>{horaire(live.debut, live.fin)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              {passe ? (
                <MonitorPlay className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Video className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              {passe ? (rediffusion ? "Rediffusion disponible" : live.rediffusion?.ouvreLe ? "Rediffusion à venir" : "Pas de rediffusion") : live.lieu}
            </span>
          </div>
          {live.description && !passe ? <p className="mt-0.5 max-w-texte text-sm text-ink-2">{live.description}</p> : null}
        </div>

        <div className="col-start-2 grid justify-items-start gap-1.5 @min-[760px]:col-start-3 @min-[760px]:justify-items-end">
          {live.rejoindre ? (
            <>
              {/* Un <a> et pas un <Link> : la route note la présence, elle ne doit jamais être préchargée. */}
              <a href={live.rejoindre} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: passe ? "outline" : "default" })}>
                <Radio className={direct ? "icone-arcs" : undefined} strokeWidth={1.75} aria-hidden="true" />
                Rejoindre le live
                <span className="sr-only"> {guillemets(live.titre)} (nouvel onglet)</span>
              </a>
              <span className="text-xs text-ink-3">
                {passe ? "Terminé à " : direct ? "Commencé à " : "Commence à "}
                <span className="font-medium text-ink-2 tabular-nums">{heure(passe ? live.fin : live.debut)}</span>
              </span>
            </>
          ) : direct ? (
            <span className="text-xs text-ink-3">Le lien de la visio arrive</span>
          ) : live.rappel ? (
            <RappelLive
              key={`${live.rappel.etat}-${live.rappel.modifiable}`}
              evenementId={live.id}
              titre={live.titre}
              etat={live.rappel.etat}
              envoi={live.rappel.envoi.toISOString()}
              modifiable={live.rappel.modifiable}
              className="@min-[760px]:justify-end"
            />
          ) : null}
          {rediffusion ? (
            <Link href={rediffusion.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Play data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              Voir la rediffusion
            </Link>
          ) : null}
          <Presence live={live} />
        </div>
      </div>
      {live.themes ? <ThemesLive evenementId={live.id} titreLive={live.titre} themes={live.themes} /> : null}
    </li>
  );
}

// Lives du tag dans son espace : à venir et en cours d'abord (du plus proche au plus lointain), puis les passés (du plus
// récent au plus ancien). Sans live à venir, la section s'appelle directement « Lives passés » (pas d'absence en tête).
// Tag à présence suivie : « 3 lives suivis sur 5 » en tête, avec la barre et le pourcentage.
// `tousLesLives` : le groupe donne l'accès aux lives sans en avoir à lui ; l'état vide renvoie alors à la page des lives
// au lieu de dire qu'aucun live n'est prévu.
export function LivesEspace({
  lives: tous,
  enTete,
  presence,
  tousLesLives = false,
}: {
  lives: EspaceOffre["lives"];
  // Live déjà montré par la bande en tête de la page : il ne se répète pas ici, sauf s'il attend des thèmes
  enTete?: string;
  presence: EspaceOffre["presence"];
  tousLesLives?: boolean;
}) {
  const lives = { ...tous, aVenir: tous.aVenir.filter((l) => l.id !== enTete || l.themes) };
  if (enTete && !lives.aVenir.length && !lives.passes.length) return null;
  const total = lives.aVenir.length + lives.passes.length;
  const seulementPasses = !lives.aVenir.length && lives.passes.length > 0;
  const valeur = presence?.passes ? Math.round((presence.suivis / presence.passes) * 100) : 0;
  return (
    <section aria-labelledby="titre-lives" id="lives" className="grid scroll-mt-24 gap-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-2.5">
          <h2 id="titre-lives" className="titre-section">
            {seulementPasses ? (lives.passes.length > 1 ? "Lives passés" : "Live passé") : "Lives"}
          </h2>
          {total > 1 ? <span className="donnee text-ink-3">{total}</span> : null}
        </div>
        {presence && presence.passes >= 3 ? (
          <div className="grid min-w-[220px] gap-1.5">
            <p className="texte-meta text-ink-2">
              <span className="donnee font-semibold text-ink">{presence.suivis}</span>
              {INSECABLE}
              {presence.suivis > 1 ? "lives suivis" : "live suivi"} sur <span className="donnee font-semibold text-ink">{presence.passes}</span>
              <span className="sr-only">
                {FINE}: {pourcentage(valeur)}
              </span>
            </p>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5" aria-hidden="true">
              <Meter value={valeur} taille="fine">
                <MeterTrack>
                  <MeterIndicator />
                </MeterTrack>
              </Meter>
              <span className="donnee text-xs text-ink-3">{pourcentage(valeur)}</span>
            </div>
          </div>
        ) : presence && !presence.passes ? (
          <p className="texte-meta text-ink-3">Votre présence se note quand vous rejoignez un live</p>
        ) : null}
      </div>
      <div className={cardVariants()}>
        {total ? (
          <>
            {lives.aVenir.length ? (
              <ol aria-label="Lives à venir" className="grid">
                {lives.aVenir.map((live) => (
                  <LigneLive key={live.id} live={live} />
                ))}
              </ol>
            ) : null}
            {lives.passes.length ? (
              <>
                {seulementPasses ? null : (
                  <p className="surtitre border-t border-line bg-surface-2 px-ligne py-2.5 dark:bg-hover/50" aria-hidden="true">
                    {pluriel(lives.passes.length, "live passé", "lives passés")}
                  </p>
                )}
                <ol aria-label="Lives passés" className="grid">
                  {lives.passes.map((live) => (
                    <LigneLive key={live.id} live={live} />
                  ))}
                </ol>
              </>
            ) : null}
          </>
        ) : tousLesLives ? (
          <EtatVide
            Icone={CalendarDays}
            titre="Aucun live réservé à ce groupe"
            className="py-8"
            action={
              <Link href="/evenements" className={buttonVariants({ variant: "outline" })}>
                Voir les lives
              </Link>
            }
          >
            Tous vos lives sont sur la page Lives
          </EtatVide>
        ) : (
          <EtatVide Icone={CalendarDays} titre="Aucun live prévu" className="py-8">
            Les lives de ce programme arriveront ici
          </EtatVide>
        )}
      </div>
    </section>
  );
}
