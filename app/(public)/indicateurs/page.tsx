import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { indicateursPublies } from "@/app/(public)/donnees";
import { ContactsReferents, MentionsOrganisme } from "@/app/(public)/mentions-organisme";
import { CadrePublic } from "@/components/auth/cadre-public";
import { ContexteIndicateurs, IndicateursResultatsBande, NoteIndicateurs } from "@/components/admin/qualiopi/tableau/indicateurs-resultats";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterNombre, INSECABLE } from "@/lib/typographie";

// Indicateurs de résultats publiés (indicateur 2 du Référentiel national qualité), sans session : ceux de tout
// l'organisme, puis ceux de chaque formation publiée dont la fiche est publique, avec la date de calcul et la taille
// de l'échantillon. Introuvable tant que l'organisme ne les publie pas (réglage « Publier les indicateurs de résultats »).

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const donnees = await indicateursPublies();
  if (!donnees) return { title: "Page introuvable" };
  return {
    title: donnees.organisme.raisonSociale ? `Indicateurs de résultats · ${donnees.organisme.raisonSociale}` : "Indicateurs de résultats",
    description: `Satisfaction, réussite et abandon des stagiaires${donnees.organisme.raisonSociale ? ` de ${donnees.organisme.raisonSociale}` : ""}.`,
    robots: { index: true, follow: true },
  };
}

export default function PageIndicateurs() {
  return (
    <CadrePublic fond="papier" className="max-w-page-formulaire">
      <Suspense fallback={<Squelette />}>
        <Indicateurs />
      </Suspense>
    </CadrePublic>
  );
}

async function Indicateurs() {
  await connection();
  const donnees = await indicateursPublies();
  if (!donnees) notFound();
  const { organisme, indicateurs, formations } = donnees;
  // Une seule formation : ses chiffres sont ceux de l'organisme, une bande suffit
  const seule = formations.length === 1 && formations[0]!.indicateurs.stagiaires === indicateurs.stagiaires ? formations[0]! : null;

  return (
    <>
      <header className="grid gap-2">
        <h1 className="titre-page text-balance">Indicateurs de résultats</h1>
        <ContexteIndicateurs courte indicateurs={indicateurs} />
      </header>

      <section aria-labelledby="titre-organisme" className="@container grid gap-3">
        <h2 id="titre-organisme" className="titre-section">
          {seule ? (
            <Link href={`/programme/${seule.slug}`} className="relative inline-block cible-tactile hover:underline">
              {seule.titre}
              <ArrowRight className="ml-1.5 inline size-4 align-[-0.125em] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : (
            "Toutes formations"
          )}
        </h2>
        <IndicateursResultatsBande publique indicateurs={indicateurs} titreId="titre-organisme" />
        <NoteIndicateurs indicateurs={indicateurs} />
      </section>

      {(seule ? [] : formations).map((f) => (
        <section key={f.slug} aria-labelledby={`titre-${f.slug}`} className="@container grid gap-3">
          <div className="grid gap-1">
            <h2 id={`titre-${f.slug}`} className="titre-section">
              {/* La flèche reste dans le texte : un titre sur deux lignes la garde au bout de son dernier mot */}
              <Link href={`/programme/${f.slug}`} className="relative inline-block cible-tactile hover:underline">
                {f.titre}
                <ArrowRight className="ml-1.5 inline size-4 align-[-0.125em] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </h2>
            <p className="texte-meta text-ink-3">
              Sur <span className="donnee">{formaterNombre(f.indicateurs.stagiaires)}</span>
              {INSECABLE}stagiaire{f.indicateurs.stagiaires > 1 ? "s" : ""}
            </p>
          </div>
          <IndicateursResultatsBande publique indicateurs={f.indicateurs} titreId={`titre-${f.slug}`} />
        </section>
      ))}

      <ContactsReferents organisme={organisme} />
      <MentionsOrganisme organisme={organisme} />
    </>
  );
}

function Squelette() {
  return (
    <div className="grid gap-7" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des indicateurs…
      </p>
      <div className="grid gap-2">
        <Skeleton className="h-9 w-[min(100%,24rem)]" />
        <Skeleton className="h-3 w-[min(100%,26rem)]" />
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
