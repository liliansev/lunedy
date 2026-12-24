import { ExternalLink, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ContexteIndicateurs, IndicateursResultatsBande, NoteIndicateurs } from "@/components/admin/qualiopi/tableau/indicateurs-resultats";
import { FiltreEtats, lireFiltreCouverture, ListeCouverture } from "@/components/admin/qualiopi/tableau/liste-couverture";
import { Etat } from "@/components/etat";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { couverture, REFERENTIEL } from "@/lib/qualiopi/couverture";
import { indicateursOrganisme } from "@/lib/qualiopi/indicateurs";
import { exigerAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Tableau Qualiopi" };

// Tableau Qualiopi : en haut, le verdict (indicateurs couverts, ceux qui manquent) ; puis la couverture du Référentiel
// national qualité, un critère à la fois (?critere=, lib/qualiopi/couverture.ts), avec ce que la plateforme prouve, ce
// qui manque et ce qui se prépare ailleurs, filtrable par état (?etat=a-completer…) ;
// enfin les indicateurs de résultats de tout l'organisme sur les 12 derniers mois.
export default function PageQualiopi({ searchParams }: PageProps<"/admin/qualiopi">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 max-sm:gap-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Tableau searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Tableau({ searchParams }: Pick<PageProps<"/admin/qualiopi">, "searchParams">) {
  await exigerAdmin();
  const [indicateurs, etat, recherche] = await Promise.all([indicateursOrganisme(), couverture(), searchParams]);
  const filtre = lireFiltreCouverture(premier(recherche.etat));

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Tableau Qualiopi"
        action={
          <Link
            href="/admin/qualiopi/bpf"
            className={cn(buttonVariants({ variant: "outline" }), "relative cible-tactile @max-[560px]:size-9 @max-[560px]:gap-0 @max-[560px]:px-0")}
          >
            <FileSpreadsheet strokeWidth={1.75} aria-hidden="true" />
            <span className="@max-[560px]:sr-only">Bilan pédagogique et financier</span>
          </Link>
        }
      />

      <Verdict totaux={etat.totaux} />

      <section aria-labelledby="titre-referentiel" className="grid gap-3">
        <div className="grid gap-1">
          <h2 id="titre-referentiel" className="titre-section">
            Référentiel national qualité
          </h2>
          <p className="texte-meta text-ink-3">
            <a href={REFERENTIEL.source} target="_blank" rel="noopener noreferrer" className="lien relative inline-flex cible-tactile items-center gap-1">
              {REFERENTIEL.texte.charAt(0).toUpperCase() + REFERENTIEL.texte.slice(1)}
              <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          </p>
        </div>
        <FiltreEtats totaux={etat.totaux} actif={filtre} />
      </section>

      <ListeCouverture indicateurs={etat.indicateurs} filtre={filtre} critere={premier(recherche.critere)} />

      <section aria-labelledby="titre-resultats" className="grid gap-3">
        <div className="grid gap-1">
          <h2 id="titre-resultats" className="titre-section">
            Résultats de l’organisme
          </h2>
          <ContexteIndicateurs courte indicateurs={indicateurs} />
        </div>
        <IndicateursResultatsBande indicateurs={indicateurs} titreId="titre-resultats" />
        <NoteIndicateurs indicateurs={indicateurs} repliee />
      </section>
    </>
  );
}

// Où en est l'organisme, avant tout le reste : combien d'indicateurs tiennent, et l'accès direct à ceux qui manquent
function Verdict({ totaux }: { totaux: Awaited<ReturnType<typeof couverture>>["totaux"] }) {
  const total = Object.values(totaux).reduce((n, v) => n + v, 0);
  const manquent = totaux["a-completer"];
  return (
    <section
      aria-label="Où vous en êtes"
      className={cn(cardVariants({ variant: "cadre" }), "flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 dark:border-line-strong")}
    >
      <div className="grid min-w-0 flex-[1_1_16rem] gap-2">
        <p className="titre-section text-ink">
          {totaux.couvert} indicateurs couverts sur {total}
        </p>
        <Progress value={totaux.couvert} max={total} aria-label="Indicateurs couverts">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      {manquent ? (
        <Link href="/admin/qualiopi?etat=a-completer" scroll={false} className={cn(buttonVariants(), "relative cible-tactile")}>
          {manquent > 1 ? `Voir les ${manquent} à compléter` : "Voir l’indicateur à compléter"}
        </Link>
      ) : (
        <Etat ton="succes">Rien à compléter</Etat>
      )}
    </section>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement du tableau Qualiopi…
      </p>
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-3" aria-hidden="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3 w-80 max-w-full" />
        <Skeleton className="h-[260px] w-full rounded-2xl" />
      </div>
      <div className="grid gap-3" aria-hidden="true">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-9 w-[30rem] max-w-full rounded-controle" />
        <Skeleton className="h-[420px] w-full rounded-panneau" />
      </div>
    </>
  );
}
