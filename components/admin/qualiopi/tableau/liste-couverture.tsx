import { ArrowRight, ChevronDown, ListChecks } from "lucide-react";
import Link from "next/link";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { OngletsVolets, type Volet } from "@/components/onglets-volets";
import { cardVariants } from "@/components/ui/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CRITERES, type EtatCouverture, type IndicateurCouverture, LIBELLES_CATEGORIE, LIBELLES_PORTEE } from "@/lib/qualiopi/couverture";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Couverture du Référentiel national qualité : les 7 critères, chacun avec ses indicateurs en lignes (numéro, intitulé
// court, preuve fournie par la plateforme et sa page, état calculé et ses raisons, ce qu'il faut préparer ailleurs). Le
// texte officiel de l'indicateur, son champ (commun ou spécifique) et le cas des nouveaux entrants se déplient sous la
// ligne. Un contrôle segmenté filtre par état (?etat=) : ce qui reste à compléter se trouve en un clic.

export const LIBELLES_ETAT: Record<EtatCouverture, string> = {
  couvert: "Couvert",
  "a-completer": "À compléter",
  "hors-plateforme": "Hors plateforme",
  "selon-actions": "Selon vos actions",
};

// Un état est un point et un mot (composant Etat), jamais une pastille de couleur
const TON: Record<EtatCouverture, TonEtat> = {
  couvert: "succes",
  "a-completer": "attention",
  "hors-plateforme": "neutre",
  "selon-actions": "creux",
};

// Ordre du filtre : ce qui demande une action d'abord
const ORDRE: EtatCouverture[] = ["a-completer", "couvert", "selon-actions", "hors-plateforme"];

export type FiltreCouverture = EtatCouverture | "tous";

export function lireFiltreCouverture(v: string | undefined): FiltreCouverture {
  return v && (ORDRE as string[]).includes(v) ? (v as EtatCouverture) : "tous";
}

function EtatIndicateur({ etat, className }: { etat: EtatCouverture; className?: string }) {
  return (
    <Etat ton={TON[etat]} className={className}>
      {LIBELLES_ETAT[etat]}
    </Etat>
  );
}

// Filtre par état, avec les totaux en compteurs (« Tous 33 · À compléter 1 · … ») ; un état vide n'est pas proposé,
// sauf s'il est le filtre en cours.
export function FiltreEtats({ totaux, actif }: { totaux: Record<EtatCouverture, number>; actif: FiltreCouverture }) {
  const total = ORDRE.reduce((s, e) => s + totaux[e], 0);
  const href = (e: FiltreCouverture) => (e === "tous" ? "/admin/qualiopi" : `/admin/qualiopi?etat=${e}`);
  return (
    <ControleSegmente
      etiquette="Filtrer les indicateurs par état"
      intitule="État"
      scroll={false}
      actif={actif}
      elements={[
        { valeur: "tous", libelle: "Tous", compteur: formaterNombre(total), href: href("tous") },
        ...ORDRE.filter((e) => totaux[e] > 0 || e === actif).map((e) => ({
          valeur: e,
          libelle: LIBELLES_ETAT[e],
          compteur: formaterNombre(totaux[e]),
          href: href(e),
        })),
      ]}
    />
  );
}

// Champ de l'indicateur selon le guide de lecture V.10
function champ(i: IndicateurCouverture) {
  if (!i.specifique) return "Indicateur commun à toutes les catégories d’actions.";
  const liste = i.specifique.map((c) => LIBELLES_CATEGORIE[c]);
  const fin = liste.length > 1 ? `${liste.slice(0, -1).join(", ")} et ${liste.at(-1)}` : liste[0];
  return `Indicateur spécifique${FINE}: ${fin} seulement.`;
}

function LigneIndicateur({ i }: { i: IndicateurCouverture }) {
  return (
    <li
      id={`indicateur-${i.numero}`}
      className="grid scroll-mt-24 grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-t border-line px-4 py-3.5 first:border-t-0 @min-[720px]:grid-cols-[2.25rem_minmax(0,1fr)_auto]"
    >
      <span className="donnee pt-0.5 text-ink-3">{String(i.numero).padStart(2, "0")}</span>
      <div className="grid min-w-0 gap-1">
        <p className="text-sm font-medium text-pretty text-ink">{i.intitule}</p>
        {/* Au téléphone, l'état passe sous l'intitulé, sur la ligne de la portée, au lieu d'une rangée à lui en bas */}
        <p className={cn("texte-meta flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ink-3", !i.portee && "@min-[720px]:hidden")}>
          <EtatIndicateur etat={i.etat} className="@min-[720px]:hidden" />
          {i.portee ? <span>{LIBELLES_PORTEE[i.portee]} seulement</span> : null}
        </p>
        {i.preuve ? <p className="texte-meta text-pretty text-ink-2 @max-[719px]:hidden">{i.preuve}</p> : null}
        {i.raisons.length ? (
          <ul className="grid gap-0.5">
            {i.raisons.map((r) => (
              <li key={r} className="texte-meta text-pretty text-warn-text">
                {r}
              </li>
            ))}
          </ul>
        ) : null}
        {i.aPreparer ? (
          <p className="texte-meta text-pretty text-ink-3 @max-[719px]:hidden">
            <span className="font-medium text-ink-2">À préparer{FINE}:</span> {i.aPreparer}
          </p>
        ) : null}
        <Collapsible className="grid gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {i.lien ? (
              <Link href={i.lien.href} className="lien relative inline-flex cible-tactile w-fit items-center gap-1 text-sm">
                {i.lien.libelle}
                <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}
            <CollapsibleTrigger className="cible-tactile texte-meta relative -mx-1 inline-flex items-center gap-1 rounded-xs px-1 py-0.5 font-medium text-ink-2 hover:text-ink">
              <span className="@max-[719px]:hidden">Texte officiel</span>
              <span className="@min-[720px]:hidden">Détail</span>
              <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </CollapsibleTrigger>
          </div>
          <CollapsiblePanel>
            <div className="grid max-w-texte gap-1.5 border-l border-line-strong py-0.5 pl-3">
              {/* Au téléphone, la preuve et ce qui reste à préparer se lisent ici : la liste ne garde que l'état et les manques */}
              {i.preuve ? <p className="texte-meta text-pretty text-ink-2 @min-[720px]:hidden">{i.preuve}</p> : null}
              {i.aPreparer ? (
                <p className="texte-meta text-pretty text-ink-3 @min-[720px]:hidden">
                  <span className="font-medium text-ink-2">À préparer{FINE}:</span> {i.aPreparer}
                </p>
              ) : null}
              <p className="texte-meta text-pretty text-ink-2">
                <span className="font-medium @min-[720px]:hidden">Texte officiel{FINE}: </span>
                {i.texteOfficiel}
              </p>
              <p className="texte-meta text-pretty text-ink-3">{champ(i)}</p>
              {i.nouveauxEntrants ? (
                <p className="texte-meta text-pretty text-ink-3">
                  Nouveaux entrants{FINE}: processus vérifié à l’audit initial, mise en œuvre à l’audit de surveillance.
                </p>
              ) : null}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </div>
      <div className="hidden @min-[720px]:block @min-[720px]:pt-0.5">
        <EtatIndicateur etat={i.etat} />
      </div>
    </li>
  );
}

// Un critère à la fois : rail des critères à gauche dès 860 px de contenu, rangée d'onglets au téléphone
// (components/onglets-volets.tsx, `?critere=`). Seuls les critères qui ont des indicateurs sous le filtre d'état ont
// leur volet ; un point signale ceux qui ont un indicateur à compléter. L'intitulé officiel du critère ouvre son volet.
export function ListeCouverture({ indicateurs, filtre, critere }: { indicateurs: IndicateurCouverture[]; filtre: FiltreCouverture; critere?: string }) {
  const retenus = filtre === "tous" ? indicateurs : indicateurs.filter((i) => i.etat === filtre);
  if (!retenus.length) {
    return (
      <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        <EtatVide Icone={ListChecks} titre={`Aucun indicateur «${FINE}${LIBELLES_ETAT[filtre as EtatCouverture]}${FINE}»`} className="py-8">
          Le référentiel complet est sous «{FINE}Tous{FINE}»
        </EtatVide>
      </div>
    );
  }
  const volets: Volet[] = CRITERES.flatMap((c) => {
    const liste = retenus.filter((i) => i.critere === c.numero);
    if (!liste.length) return [];
    const aCompleter = liste.filter((i) => i.etat === "a-completer").length;
    const nombre = `${formaterNombre(liste.length)}${INSECABLE}${liste.length > 1 ? "indicateurs" : "indicateur"}`;
    return [
      {
        cle: String(c.numero),
        libelle: c.court,
        icone: <span className="donnee w-3 shrink-0 text-center text-[0.8125rem] text-ink-3">{c.numero}</span>,
        // Le compte « à compléter » d'un critère, seulement dans la vue complète (le filtre le dit déjà sinon)
        detail:
          filtre === "tous" && aCompleter ? (
            <>
              {nombre} · <span className="text-warn-text">{formaterNombre(aCompleter)} à compléter</span>
            </>
          ) : (
            nombre
          ),
        point: aCompleter > 0,
        pointLu: aCompleter ? `${formaterNombre(aCompleter)} à compléter` : undefined,
        contenu: (
          <section aria-labelledby={`critere-${c.numero}`} className="grid gap-3">
            <div className="grid gap-1">
              <h2 id={`critere-${c.numero}`} className="titre-section text-pretty">
                {c.intitule}
              </h2>
              <p className="texte-meta text-ink-3">
                Critère <span className="donnee">{c.numero}</span> · {nombre}
                {aCompleter ? (
                  <span className="text-warn-text">
                    {" "}
                    · <span className="donnee">{formaterNombre(aCompleter)}</span> à compléter
                  </span>
                ) : null}
              </p>
            </div>
            <ol className={cn(cardVariants({ variant: "cadre" }), "grid dark:border-line-strong")}>
              {liste.map((i) => (
                <LigneIndicateur key={i.numero} i={i} />
              ))}
            </ol>
          </section>
        ),
      },
    ];
  });
  return <OngletsVolets volets={volets} initial={critere} etiquette="Critères du référentiel" parametre="critere" disposition="cote" />;
}
