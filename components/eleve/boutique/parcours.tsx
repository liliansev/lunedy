import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { FormeNoeud } from "@/components/eleve/boutique/fil-offre";
import type { NatureFil } from "@/components/eleve/boutique/format-offre";
import { etatDeLAcces } from "@/components/eleve/etat-acces";
import { dateLongue, heure, insecable, metaFormation, pluriel, suite } from "@/components/eleve/format";
import { Mesure } from "@/components/eleve/mesure";
import { Etat } from "@/components/etat";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { FormationIncluse, LiveInclus, ModuleInclus, OffreBoutique } from "@/lib/boutique";
import type { AccesFormation } from "@/lib/catalogue";
import { formaterMinutes } from "@/lib/duree";
import { libelleDuree } from "@/lib/durees-offre";
import { cn } from "@/lib/utils";

// Au-delà de six modules, les cinq premiers restent dépliés et la suite se replie : un programme de 17 modules ne doit
// pas repousser le choix de la formule à trois écrans (au téléphone, la carte des formules vient après le parcours).
const MODULES_VISIBLES = 5;

type AccesTermine = Extract<AccesFormation, { etat: "termine" }>;

// Une ligne du fil : la gouttière de 24 px porte le nœud et le rail (au-dessus et au-dessous du nœud, sauf aux deux bouts
// du parcours), le contenu suit. `y` : hauteur du centre du nœud depuis le haut de la ligne, sur la première ligne du
// texte. Le rail court d'une ligne à l'autre sans trou : les marges sont dans le contenu, pas sur la ligne.
function Ligne({
  nature,
  appuye = false,
  vide = false,
  direct = false,
  premier,
  dernier,
  titre = false,
  children,
  as: Balise = "li",
}: {
  nature: NatureFil;
  appuye?: boolean;
  vide?: boolean;
  direct?: boolean;
  premier: boolean;
  dernier: boolean;
  titre?: boolean;
  children: ReactNode;
  as?: "li" | "div";
}) {
  const y = titre ? 26 : 21;
  return (
    <Balise className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-4" style={{ "--y": `${y}px` } as CSSProperties}>
      <span aria-hidden="true" className="relative flex justify-center">
        {premier ? null : <span className="absolute top-0 h-(--y) w-[1.5px] bg-line-strong" />}
        {dernier ? null : <span className="absolute top-(--y) bottom-0 w-[1.5px] bg-line-strong" />}
        <span className="relative mt-[calc(var(--y)-7px)] grid size-3.5 place-items-center">
          {direct ? (
            <span className="point-onde" />
          ) : (
            <FormeNoeud nature={nature} sur="page" vide={vide} petite={!titre} className={appuye ? "border-2 text-ink-2" : undefined} />
          )}
        </span>
      </span>
      <div className={cn("min-w-0", titre ? "pt-4 pb-2.5" : "py-2.5")}>{children}</div>
    </Balise>
  );
}

// Un module : son titre et, à droite (en dessous sur un écran étroit), « 9 leçons · 1 h 27 » (« Bonus · 6 leçons · 52 min »
// pour un module optionnel). Pas de repère « M2 » : le
// titre saisi porte souvent déjà son rang. Rien ne se presse : le contenu s'ouvre à l'inscription.
function LigneModule({ module, premier, dernier }: { module: ModuleInclus; premier: boolean; dernier: boolean }) {
  const mesure = suite(
    module.optionnel ? "Bonus" : null,
    pluriel(module.lecons, "leçon"),
    formaterMinutes(module.dureeVideo),
    module.jalons ? pluriel(module.jalons, "jalon") : null,
  );
  return (
    <Ligne nature="module" premier={premier} dernier={dernier}>
      <div className="grid gap-x-4 gap-y-0.5 @min-[520px]:grid-cols-[minmax(0,1fr)_auto] @min-[520px]:items-baseline">
        <span className="text-[0.9375rem] leading-snug font-medium text-pretty text-ink">{module.titre}</span>
        <span className="texte-meta whitespace-nowrap text-ink-3">
          <Mesure texte={mesure} />
        </span>
      </div>
    </Ligne>
  );
}

// Une formation : son titre (h3) et sa mesure, puis ses modules sur le fil, la suite repliée au-delà de six. Déjà suivie :
// « Déjà dans vos formations », avec le lien ; suivie autrefois, accès terminé : l'état de l'accès, comme sur l'accueil
// (components/eleve/etat-acces.ts : rouge pour un retrait seulement).
function GroupeFormation({ formation, acces, premier, dernier }: { formation: FormationIncluse; acces?: AccesTermine; premier: boolean; dernier: boolean }) {
  const fin = formation.accesTermine ? etatDeLAcces(acces ?? { etat: "termine", le: null }) : null;
  const replier = formation.modules.length > MODULES_VISIBLES + 1;
  const visibles = replier ? formation.modules.slice(0, MODULES_VISIBLES) : formation.modules;
  const replies = replier ? formation.modules.slice(MODULES_VISIBLES) : [];
  const sansModule = !formation.modules.length;
  return (
    <li aria-labelledby={`formation-${formation.id}`}>
      <Ligne as="div" nature="formation" appuye titre premier={premier} dernier={dernier && sansModule}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <h3 id={`formation-${formation.id}`} className="titre-carte">
            {formation.titre}
          </h3>
          {formation.ouverte ? (
            <Badge variant="valide" className="relative cible-tactile overflow-visible" render={<Link href={`/formations/${formation.slug}`} />}>
              Déjà dans vos formations
            </Badge>
          ) : fin ? (
            <Link href={`/formations/${formation.slug}`} className="relative cible-tactile rounded-chip transition-opacity hover:opacity-80">
              <Etat ton={fin.ton}>{fin.texte}</Etat>
            </Link>
          ) : null}
        </div>
        <p className="texte-meta mt-1 text-ink-3">
          <Mesure
            texte={suite(
              formation.modules.length ? pluriel(formation.modules.length, "module") : null,
              metaFormation(formation.totalLecons, formation.dureeVideo),
            )}
          />
        </p>
        {sansModule ? <p className="texte-meta mt-1 text-ink-3">Programme en préparation</p> : null}
      </Ligne>
      {visibles.length ? (
        <ol aria-label={`Modules de ${formation.titre}`}>
          {visibles.map((module, i) => (
            <LigneModule key={`${module.numero}-${i}`} module={module} premier={false} dernier={dernier && !replier && i === visibles.length - 1} />
          ))}
        </ol>
      ) : null}
      {replies.length ? (
        <Collapsible>
          <CollapsiblePanel>
            <ol aria-label={`Suite des modules de ${formation.titre}`}>
              {replies.map((module, i) => (
                <LigneModule key={`${module.numero}-${i + MODULES_VISIBLES}`} module={module} premier={false} dernier={false} />
              ))}
            </ol>
          </CollapsiblePanel>
          <Ligne as="div" nature="module" vide premier={false} dernier={dernier}>
            <CollapsibleTrigger className="group/repli relative -my-1.5 inline-flex cible-tactile min-h-9 items-center gap-1.5 rounded-chip py-1.5 text-left text-sm font-semibold text-ink hover:text-ink-2">
              <span className="group-data-[open]/repli:hidden">Voir {replies.length > 1 ? `les ${replies.length} autres modules` : "le dernier module"}</span>
              <span className="hidden group-data-[open]/repli:inline">Replier les modules</span>
              <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </CollapsibleTrigger>
          </Ligne>
        </Collapsible>
      ) : null}
    </li>
  );
}

// Un live à venir : titre, puis jour, heure de Paris et lieu sur une ligne qui ne se coupe qu'après un « · » ; en cours,
// « En direct » et le point à onde à la place du nœud.
function LigneLive({ live, dernier }: { live: LiveInclus; dernier: boolean }) {
  return (
    <Ligne nature="live" direct={live.direct} premier={false} dernier={dernier}>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {live.direct ? <BadgeDirect /> : null}
        <span className="text-[0.9375rem] leading-snug font-medium text-pretty text-ink">{live.titre}</span>
      </span>
      <p className="texte-meta mt-0.5 text-ink-3">
        <Mesure texte={suite(dateLongue(live.debut), insecable(`${heure(live.debut)} – ${heure(live.fin)}`), live.lieu)} />
      </p>
    </Ligne>
  );
}

// « Le parcours » de la vitrine, lu sur les groupes d'accès de l'offre : chaque formation et ses modules, les lives à
// venir (avec la durée de l'accès quand l'offre la donne), les livrables à rendre, sur un seul fil, dans l'ordre où
// l'élève les rencontre. Rien de saisi à la main. Les nœuds reprennent les formes du fil de l'en-tête.
export function SectionParcours({
  offre,
  acces,
  className,
}: {
  offre: Pick<OffreBoutique, "formations" | "lives" | "ateliers" | "accesLives">;
  acces?: ReadonlyMap<string, AccesTermine>;
  className?: string;
}) {
  const { formations, lives, ateliers, accesLives } = offre;
  const avecLives = lives.length > 0 || accesLives !== null;
  const vide = !formations.length && !avecLives && !ateliers;
  return (
    <section aria-labelledby="titre-parcours" className={cn("@container grid min-w-0 gap-2", className)}>
      <h2 id="titre-parcours" className="titre-section">
        Le parcours
      </h2>
      {vide ? (
        <p className="texte-meta text-ink-3">Le détail de l’offre arrive bientôt</p>
      ) : (
        <ol className="grid">
          {formations.map((formation, i) => (
            <GroupeFormation
              key={formation.id}
              formation={formation}
              acces={acces?.get(formation.id)}
              premier={i === 0}
              dernier={i === formations.length - 1 && !avecLives && !ateliers}
            />
          ))}
          {avecLives ? (
            <li aria-labelledby="titre-lives">
              <Ligne as="div" nature="live" appuye titre premier={!formations.length} dernier={!lives.length && !accesLives && !ateliers}>
                <h3 id="titre-lives" className="titre-carte">
                  {accesLives ? "Accès aux lives" : pluriel(lives.length, "live à venir", "lives à venir")}
                </h3>
                <p className="texte-meta mt-1 text-ink-3">
                  {accesLives
                    ? accesLives.jours
                      ? `Pendant ${libelleDuree(accesLives.jours)}, dès l’achat`
                      : "Sans limite de durée"
                    : "Réservés aux inscrits"}
                </p>
              </Ligne>
              {lives.length ? (
                <ol aria-label="Lives à venir">
                  {lives.map((live, i) => (
                    <LigneLive key={live.id} live={live} dernier={!ateliers && i === lives.length - 1} />
                  ))}
                </ol>
              ) : (
                <Ligne as="div" nature="live" vide premier={false} dernier={!ateliers}>
                  <p className="texte-meta text-ink-3">Les prochains lives s’affichent ici dès qu’ils sont programmés</p>
                </Ligne>
              )}
            </li>
          ) : null}
          {ateliers ? (
            <Ligne nature="livrable" appuye titre premier={!formations.length && !avecLives} dernier>
              <h3 className="titre-carte">{pluriel(ateliers, "livrable à rendre", "livrables à rendre")}</h3>
              <p className="texte-meta mt-1 text-pretty text-ink-3">Corrigés par l’équipe, avec un retour</p>
            </Ligne>
          ) : null}
        </ol>
      )}
    </section>
  );
}
