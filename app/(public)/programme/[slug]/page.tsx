import { ArrowRight, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { programmePublic } from "@/app/(public)/donnees";
import { ContactsReferents, MentionsOrganisme } from "@/app/(public)/mentions-organisme";
import { CadrePublic } from "@/components/auth/cadre-public";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { ContexteIndicateurs, IndicateursResultatsBande, NoteIndicateurs } from "@/components/admin/qualiopi/tableau/indicateurs-resultats";
import { LienContact } from "@/components/contact";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import type { FicheFormation } from "@/lib/validations/qualiopi";

// Page de programme publique d'une formation (indicateurs 1 et 2 du Référentiel national qualité), sans session :
// la fiche saisie dans les réglages de la formation, le programme (modules publiés), les indicateurs de résultats de
// la formation s'ils sont publiés, les contacts des référents et les mentions de l'organisme. Introuvable (404) tant
// que la formation n'est pas publiée ou que sa fiche n'est pas publique. Indexable : l'information doit être
// accessible au public.

export async function generateMetadata({ params }: PageProps<"/programme/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const donnees = await programmePublic(slug);
  if (!donnees) return { title: "Programme introuvable" };
  const { formation, fiche } = donnees;
  return {
    title: `${formation.titre} · Programme`,
    description: formation.sousTitre ?? fiche.objectifs?.slice(0, 160) ?? undefined,
    robots: { index: true, follow: true },
  };
}

export default function PageProgramme({ params }: PageProps<"/programme/[slug]">) {
  return (
    <CadrePublic fond="papier" className="max-w-page-formulaire">
      <Suspense fallback={<Squelette />}>
        <Programme params={params} />
      </Suspense>
    </CadrePublic>
  );
}

const MODALITES: Record<NonNullable<FicheFormation["modalite"]>, string> = {
  distanciel: "À distance",
  presentiel: "En présentiel",
  mixte: "Mixte, à distance et en présentiel",
};

const UNE_DECIMALE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// Rubriques de la fiche, dans l'ordre de lecture d'un futur stagiaire ; une rubrique vide n'apparaît pas. Les textes
// longs sont en Markdown (listes d'objectifs), lus comme une leçon ; durée et modalité restent en texte simple.
function rubriques(fiche: FicheFormation) {
  const duree = fiche.dureeHeures ? `${UNE_DECIMALE.format(fiche.dureeHeures)}${INSECABLE}heure${fiche.dureeHeures >= 2 ? "s" : ""}` : null;
  return [
    { cle: "objectifs", titre: "Objectifs", texte: fiche.objectifs },
    { cle: "public", titre: "Public visé", texte: fiche.publicVise },
    { cle: "prerequis", titre: "Prérequis", texte: fiche.prerequis },
    { cle: "duree", titre: "Durée", texte: duree, simple: true },
    { cle: "modalite", titre: "Modalité", texte: fiche.modalite ? MODALITES[fiche.modalite] : null, simple: true },
    { cle: "delai", titre: "Délai d’accès", texte: fiche.delaiAcces },
    { cle: "tarif", titre: "Tarif", texte: fiche.tarif },
    { cle: "methodes", titre: "Méthodes mobilisées", texte: fiche.methodes },
    { cle: "evaluation", titre: "Modalités d’évaluation", texte: fiche.modalitesEvaluation },
    { cle: "accessibilite", titre: "Accessibilité aux personnes en situation de handicap", texte: fiche.accessibilite },
    { cle: "certification", titre: "Certification", texte: fiche.certification },
    { cle: "debouches", titre: "Débouchés et suites de parcours", texte: fiche.debouches },
  ].filter((r): r is { cle: string; titre: string; texte: string; simple?: boolean } => Boolean(r.texte));
}

async function Programme({ params }: Pick<PageProps<"/programme/[slug]">, "params">) {
  const { slug } = await params;
  const donnees = await programmePublic(slug);
  if (!donnees) notFound();
  const { formation, fiche, organisme, indicateurs } = donnees;
  // Ce qu'on compare d'abord, en tête : durée, modalité, délai, tarif. Un texte long reste dans la fiche.
  const toutes = rubriques(fiche);
  const estRepere = (r: (typeof toutes)[number]) => r.simple || ((r.cle === "tarif" || r.cle === "delai") && r.texte.length <= 60 && !r.texte.includes("\n"));
  const reperes = toutes.filter(estRepere);
  const lecons = formation.modules.reduce((n, m) => n + m.lecons, 0);
  const numerotes = formation.modules.every((m) => /^module\s+\d/i.test(m.titre));

  return (
    <>
      <header className="grid gap-2">
        <h1 className="titre-page text-balance">{formation.titre}</h1>
        {formation.sousTitre ? <p className="max-w-texte text-pretty text-ink-2">{typographie(formation.sousTitre)}</p> : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <LienContact className={buttonVariants()}>
            <Mail data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Demander une place
          </LienContact>
          {formation.modules.length ? (
            <a href="#titre-contenu" className={buttonVariants({ variant: "outline" })}>
              Voir le contenu
            </a>
          ) : null}
        </div>
      </header>

      {reperes.length ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {reperes.map((r) => (
            <div key={r.cle} className="grid content-start gap-0.5">
              <dt className="texte-meta text-ink-3">{r.titre}</dt>
              <dd className="min-w-0 text-sm font-medium text-pretty text-ink">{typographie(r.texte)}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <Card className="gap-0 py-0">
        <dl className="grid">
          {toutes
            .filter((r) => !estRepere(r))
            .map((r) => (
              <div key={r.cle} className="grid gap-1 border-t border-line px-5 py-4 first:border-t-0 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-6">
                <dt className="text-sm font-medium text-ink">{r.titre}</dt>
                <dd className="min-w-0 text-sm text-pretty text-ink-2">
                  <ContenuMarkdown source={r.texte} encart />
                </dd>
              </div>
            ))}
        </dl>
      </Card>

      {formation.modules.length ? (
        <section aria-labelledby="titre-contenu" className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="titre-contenu" className="titre-section scroll-mt-20">
              Contenu
            </h2>
            <p className="texte-meta text-ink-3">
              <span className="donnee">{formaterNombre(formation.modules.length)}</span> module{formation.modules.length > 1 ? "s" : ""},{" "}
              <span className="donnee">{formaterNombre(lecons)}</span> leçon{lecons > 1 ? "s" : ""}
            </p>
          </div>
          <Card className="gap-0 py-0">
            <ol className="grid">
              {formation.modules.map((m, i) => (
                <li key={m.id} className="flex items-baseline gap-x-3 border-t border-line px-5 py-3 first:border-t-0">
                  {/* « Module 1 · … » porte déjà son numéro */}
                  {numerotes ? null : <span className="donnee w-6 flex-none text-ink-3">{i + 1}</span>}
                  <span className="min-w-0 flex-1 text-sm text-ink">{typographie(m.titre)}</span>
                  <span className="texte-meta flex-none text-ink-3">
                    <span className="donnee">{formaterNombre(m.lecons)}</span>
                    {INSECABLE}leçon{m.lecons > 1 ? "s" : ""}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </section>
      ) : null}

      {indicateurs ? (
        <section aria-labelledby="titre-resultats" className="@container grid gap-3">
          <div className="grid gap-1">
            <h2 id="titre-resultats" className="titre-section">
              Résultats de la formation
            </h2>
            <ContexteIndicateurs courte indicateurs={indicateurs} />
          </div>
          <IndicateursResultatsBande publique indicateurs={indicateurs} titreId="titre-resultats" />
          <NoteIndicateurs indicateurs={indicateurs} />
          <Link href="/indicateurs" className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm">
            Tous les indicateurs de l’organisme
            <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      <ContactsReferents organisme={organisme} />
      <MentionsOrganisme organisme={organisme} />
    </>
  );
}

function Squelette() {
  return (
    <div className="grid gap-7" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement du programme…
      </p>
      <div className="grid gap-2">
        <Skeleton className="h-9 w-[min(100%,28rem)]" />
        <Skeleton className="h-4 w-[min(100%,22rem)]" />
      </div>
      <Card className="gap-0 py-0" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="grid gap-2 border-t border-line px-5 py-4 first:border-t-0">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-full max-w-md" />
          </div>
        ))}
      </Card>
    </div>
  );
}
