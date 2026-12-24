import { ArrowRight, Check, Flag } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { REPERE_AFFICHE } from "@/components/lecon/gabarit";
import { ICONE_TYPE } from "@/components/lecon/types-lecon";
import { Scene } from "@/components/scene";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import type { LeconDuFil } from "@/lib/formation";
import { FINE as NB, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Nœud du jalon, posé sur la scène compacte de la bande sombre (SceneLecon) : rond pointillé tant que le module n'est pas
// fini, disque nacré à coche encre une fois atteint (la place du bouton de lecture d’une vidéo, même dessin).
export function NoeudJalon({ atteint }: { atteint: boolean }) {
  return (
    <span
      className={cn(
        REPERE_AFFICHE,
        "grid place-items-center rounded-full",
        atteint ? "bg-lecture text-on-lecture shadow-bouton-lecture" : "border-2 border-dashed border-on-canvas/30 text-on-canvas-2",
      )}
    >
      {atteint ? <Check strokeWidth={2.25} /> : <Flag strokeWidth={1.75} />}
    </span>
  );
}

type ModuleSuivant = { slug: string; nom: string; ouvreLe: string | null };

// « 2/4 leçons », compté en mono (la forme unique des comptes de la leçon, 2026-11-13), le mot en Inter ; la phrase
// complète pour les lecteurs d'écran.
function Compte({ faites, total, unite = "leçon" }: { faites: number; total: number; unite?: string }) {
  return (
    <>
      <span className="donnee" aria-hidden="true">
        {faites}/{total}
      </span>
      <span aria-hidden="true">
        {" "}
        {unite}
        {total > 1 ? "s" : ""}
      </span>
      <span className="sr-only">
        {faites} {unite}
        {faites > 1 ? "s" : ""} sur {total}
      </span>
    </>
  );
}

// Jalon. Ce n'est pas une leçon : il se valide seul quand son module est fini, ne compte pas dans le total et n'a ni
// actions ni questions. La scène de la bande dit son état (NoeudJalon) ; dessous : - atteint : le module accompli, sur
// la scène, dans le gabarit de la célébration du lecteur (fil du module, titre, compétences cochées), puis la suite («
// Module suivant », sa date d'ouverture, ou le retour à la formation finie). Dit une fois (2026-11-13) : plus de
// pastille « 3/3 leçons faites » (le fil les montre), ni de ligne « Votre formation » avec sa barre (le programme, à
// côté, la porte) ; une formation finie le dit en une phrase ; - pas encore : ce qui reste à faire dans le module (en
// liens), ce que l'élève saura, et la suite en secondaire.
export function Jalon({
  slugFormation,
  nomModule,
  titreTermine,
  atteint,
  competences,
  faites,
  comptees,
  formation,
  restantes,
  moduleSuivant,
}: {
  slugFormation: string;
  // « Module 1 », et le titre de la célébration (« Module 1 terminé », lib/lecon-noms.ts)
  nomModule: string;
  titreTermine: string;
  atteint: boolean;
  competences: string[];
  faites: number;
  comptees: number;
  formation: { terminees: number; total: number };
  restantes: Pick<LeconDuFil, "id" | "slug" | "titre" | "type">[];
  moduleSuivant: ModuleSuivant | null;
}) {
  return atteint ? (
    <ModuleAccompli
      slugFormation={slugFormation}
      titre={titreTermine}
      competences={competences}
      comptees={comptees}
      formation={formation}
      moduleSuivant={moduleSuivant}
    />
  ) : (
    <JalonAVenir
      slugFormation={slugFormation}
      nomModule={nomModule}
      competences={competences}
      faites={faites}
      comptees={comptees}
      restantes={restantes}
      moduleSuivant={moduleSuivant}
    />
  );
}

// Le module parcouru, dans la langue des couvertures (le fil de nœuds jaunes qui avance, signature de la direction C) :
// un nœud plein par leçon faite, reliés par un rail jaune, jusqu'au jalon, rond, à son halo. Décoratif : le compte est
// dit dans le titre pour les lecteurs d'écran ; les nœuds jaunes portent une coche noire. Au-delà de 24 leçons, les nœuds rapetissent pour tenir dans la carte.
function FilDuModule({ lecons }: { lecons: number }) {
  const serre = lecons > 24;
  return (
    <div aria-hidden="true" className="flex items-center">
      {Array.from({ length: lecons }, (_, i) => (
        <Fragment key={i}>
          <span
            className={cn("grid shrink-0 place-items-center rounded-[5px] bg-canvas-accent text-on-canvas-accent", serre ? "size-2.5 rounded-[3px]" : "size-4")}
          >
            {serre ? null : <Check className="size-2.5" strokeWidth={3.5} />}
          </span>
          <span className="h-0.5 max-w-12 min-w-1 flex-1 bg-canvas-accent" />
        </Fragment>
      ))}
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-lecture text-on-lecture shadow-bouton-lecture">
        <Flag className="size-3.5" strokeWidth={2.25} />
      </span>
    </div>
  );
}

function ModuleAccompli({
  slugFormation,
  titre,
  competences,
  comptees,
  formation,
  moduleSuivant,
}: {
  slugFormation: string;
  titre: string;
  competences: string[];
  comptees: number;
  formation: { terminees: number; total: number };
  moduleSuivant: ModuleSuivant | null;
}) {
  const finie = formation.total > 0 && formation.terminees === formation.total;
  return (
    <Scene coins="carte" lueur className="grid max-w-lecon gap-6 p-carte">
      <div className="grid gap-3">
        {comptees ? <FilDuModule lecons={comptees} /> : null}
        <h2 className="mt-2 titre-page titres-denses text-balance text-on-canvas">
          {typographie(titre)}
          <span className="sr-only">
            {NB}: {comptees} leçon{comptees > 1 ? "s" : ""} faite{comptees > 1 ? "s" : ""}
          </span>
        </h2>
        {finie ? <p className="text-on-canvas-2">Vous avez fait toutes les leçons de la formation.</p> : null}
      </div>

      {competences.length ? (
        <section aria-labelledby="jalon-competences" className="grid gap-3">
          <h3 id="jalon-competences" className="titre-carte text-on-canvas">
            Vous savez maintenant
          </h3>
          <ul className="grid gap-2.5">
            {competences.map((c, i) => (
              <li key={i} className="grid grid-cols-[18px_minmax(0,1fr)] items-start gap-2.5 text-on-canvas">
                {/* Coche en or foncé sur la scène claire (5,5:1), jaune sur la scène sombre : jamais de jaune sur du clair. */}
                <Check className="mt-[3px] size-[18px] text-canvas-accent-trait" strokeWidth={2.25} aria-hidden="true" />
                <span>{typographie(c)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Action principale de la page : noire sur la scène claire, jaune sur la scène sombre (variante principale). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-canvas-line pt-5">
        {moduleSuivant && !finie ? (
          moduleSuivant.ouvreLe ? (
            <>
              <Button size="lg" disabled>
                Module suivant
                <ArrowRight strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <span className="texte-meta text-on-canvas-2">S’ouvre le {moduleSuivant.ouvreLe}</span>
            </>
          ) : (
            <>
              <Link href={`/formations/${slugFormation}/${moduleSuivant.slug}`} className={buttonVariants({ size: "lg" })}>
                Module suivant
                <ArrowRight strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <span className="texte-meta min-w-0 text-on-canvas-2">{moduleSuivant.nom}</span>
            </>
          )
        ) : (
          <Link href={`/formations/${slugFormation}`} className={buttonVariants({ variant: finie ? "default" : "scene", size: "lg" })}>
            Revenir à la formation
            <ArrowRight strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>
    </Scene>
  );
}

function JalonAVenir({
  slugFormation,
  nomModule,
  competences,
  faites,
  comptees,
  restantes,
  moduleSuivant,
}: {
  slugFormation: string;
  nomModule: string;
  competences: string[];
  faites: number;
  comptees: number;
  restantes: Pick<LeconDuFil, "id" | "slug" | "titre" | "type">[];
  moduleSuivant: ModuleSuivant | null;
}) {
  const reste = restantes.length;
  return (
    <div className="grid max-w-lecon gap-6">
      <div className="grid gap-3">
        <p className="text-ink-2">
          Encore {reste}
          {INSECABLE}leçon{reste > 1 ? "s" : ""} avant ce jalon. Il se valide tout seul quand toutes les leçons du module sont faites.
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Progress value={comptees ? (faites / comptees) * 100 : 0} aria-label={`Leçons faites, ${nomModule}`}>
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          <span className="texte-meta text-ink-2">
            <Compte faites={faites} total={comptees} />
          </span>
        </div>
      </div>

      {reste ? (
        <section aria-labelledby="jalon-reste" className="grid gap-2.5">
          <h2 id="jalon-reste" className="titre-carte">
            Il reste
          </h2>
          <ul className="grid gap-2.5">
            {restantes.map((l) => {
              const Icone = ICONE_TYPE[l.type];
              return (
                <li key={l.id} className="flex items-center gap-3">
                  <span
                    className="grid size-5 shrink-0 place-items-center rounded-chip border-[1.5px] border-control-line bg-surface text-ink-3"
                    aria-hidden="true"
                  >
                    {l.type === "VIDEO" ? null : <Icone className="size-3" strokeWidth={1.75} />}
                  </span>
                  <Link href={`/formations/${slugFormation}/${l.slug}`} className="lien relative cible-tactile">
                    {typographie(l.titre)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {competences.length ? (
        <section aria-labelledby="jalon-competences" className="grid gap-2.5">
          <h2 id="jalon-competences" className="titre-carte">
            Une fois atteint, vous saurez
          </h2>
          <ul className="grid gap-2.5">
            {competences.map((c, i) => (
              <li key={i} className="flex items-start gap-2.5 text-ink-2">
                <Flag className="mt-1 size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{typographie(c)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {moduleSuivant ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-5">
          {moduleSuivant.ouvreLe ? (
            <>
              <Button variant="outline" size="lg" disabled>
                Module suivant
                <ArrowRight strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <span className="texte-meta text-ink-3">S’ouvre le {moduleSuivant.ouvreLe}</span>
            </>
          ) : (
            <Link href={`/formations/${slugFormation}/${moduleSuivant.slug}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              Passer au module suivant
              <ArrowRight strokeWidth={1.75} aria-hidden="true" />
            </Link>
          )}
        </div>
      ) : null}
    </div>
  );
}
