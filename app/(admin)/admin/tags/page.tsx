import { Archive, Tags } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { EntetePage } from "@/components/admin/entete-page";
import { ActionsEtiquette, BoutonNouveauTag } from "@/components/admin/etiquettes";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Etiquette } from "@/components/etiquette";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { listerEtiquettes } from "@/lib/etiquettes";
import { exigerAdmin } from "@/lib/session";
import { dateInsecable, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves } from "@/lib/validations/eleves";
import { prochaineCouleur } from "@/lib/validations/tags";

export const metadata: Metadata = { title: "Tags" };

type Params = PageProps<"/admin/tags">["searchParams"];

// `?vue=archivees` montre les tags archivés. Les anciennes adresses de la page des groupes d'accès (appelés « tags »
// jusqu'au 2026-11-01) portaient `?tag=<clé>` ou `?vue=archives` : elles repartent vers /admin/groupes, paramètres gardés.
const vueSchema = z.enum(["actives", "archivees"]).catch("actives");
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
// Les automatisations qui se servent d'un tag : liste filtrée par `?etiquette=<id>`, comme la liste des élèves (filtre à
// poser côté automatisations ; sans lui, la liste entière s'affiche).
const adresseAutomatisations = (id: string) => `/admin/automatisations?etiquette=${encodeURIComponent(id)}`;
const premier = (valeur: string | string[] | undefined) => (Array.isArray(valeur) ? valeur[0] : valeur);

export default function PageTags({ searchParams }: PageProps<"/admin/tags">) {
  return (
    <main className="mx-auto w-full max-w-page-tableau px-4 py-contenu sm:px-5">
      {/* Colonne étroite ancrée à gauche du cadre des listes (Élèves, Offres) : le titre ne saute plus de 152 px d'une
          entrée de la barre à l'autre (repasse du 2026-12-05). */}
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Suspense fallback={<SqueletteTags />}>
          <ListeTags searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

// Tags des membres (modèle Etiquette) : onglets « Actifs » et « Archivés » avec leurs compteurs (seulement s'il y a des
// archivés), puis une liste étroite (page formulaire), une ligne par tag au gabarit des groupes d'accès : son nom, puis
// ses compteurs, qui mènent à ses élèves (liste des élèves filtrée) et à ses automatisations ; le menu « … » en bout de
// ligne. Un tag n'a pas de page : son nom ne mène nulle part de plus que ses élèves. « Nouveau tag » en tête de page.
// Le seul endroit qui dit que l'élève ne voit pas ses tags (la fiche se contente d'un cadenas, 2026-11-13).
async function ListeTags({ searchParams }: { searchParams: Params }) {
  await exigerAdmin();
  const brut = await searchParams;
  if (premier(brut.tag) !== undefined || premier(brut.vue) === "archives") {
    const params = new URLSearchParams();
    for (const [cle, valeur] of Object.entries(brut)) for (const v of [valeur ?? []].flat()) params.append(cle, v);
    redirect(`/admin/groupes?${params.toString()}`);
  }
  const vue = vueSchema.parse(premier(brut.vue));
  const tous = await listerEtiquettes("toutes");
  const archives = tous.filter((e) => e.archiveLe);
  const etiquettes = vue === "archivees" ? archives : tous.filter((e) => !e.archiveLe);

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Tags"
        total={tous.length}
        className="max-w-page-formulaire"
        description="Pour vous seul : l’élève ne les voit pas"
        action={vue === "actives" ? <BoutonNouveauTag couleur={prochaineCouleur(tous.map((e) => e.couleur))} /> : undefined}
        filtres={
          archives.length || vue === "archivees" ? (
            <ControleSegmente
              etiquette="Tags à afficher"
              actif={vue}
              elements={[
                { valeur: "actives", libelle: "Actifs", compteur: formaterNombre(tous.length - archives.length), href: "/admin/tags" },
                { valeur: "archivees", libelle: "Archivés", compteur: formaterNombre(archives.length), href: "/admin/tags?vue=archivees" },
              ]}
            />
          ) : undefined
        }
      />

      <section
        aria-label={vue === "archivees" ? "Tags archivés" : "Tags"}
        className={cn(cardVariants({ variant: "cadre" }), "@container max-w-page-formulaire dark:border-line-strong")}
      >
        {etiquettes.length ? (
          <ul className="grid">
            {etiquettes.map((e) => {
              const ligne = { id: e.id, nom: e.nom, couleur: e.couleur };
              return (
                <li
                  key={e.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-line px-4 py-3 last:border-b-0 @min-[560px]:grid-cols-[minmax(0,1fr)_auto_auto]"
                >
                  <div className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <Etiquette nom={e.nom} couleur={e.couleur} className="max-w-full" />
                    {e.archiveLe ? <Etat ton="neutre">{`Archivé le ${dateInsecable(JOUR.format(e.archiveLe))}`}</Etat> : null}
                  </div>
                  <p className="texte-meta col-span-2 row-start-2 flex items-center gap-3 whitespace-nowrap text-ink-3 @min-[560px]:col-span-1 @min-[560px]:col-start-2 @min-[560px]:row-start-1 @min-[560px]:justify-self-end">
                    <Link href={adresseEleves({ etiquette: e.id })} className="relative cible-tactile transition-colors hover:text-accent-text">
                      <span className="donnee text-ink-2">{formaterNombre(e.membres)}</span> élève{e.membres > 1 ? "s" : ""}
                    </Link>
                    <Link href={adresseAutomatisations(e.id)} className="relative cible-tactile transition-colors hover:text-accent-text">
                      <span className="donnee text-ink-2">{formaterNombre(e.automatisations)}</span> automatisation{e.automatisations > 1 ? "s" : ""}
                    </Link>
                  </p>
                  <div className="col-start-2 row-start-1 @min-[560px]:col-start-3">
                    <ActionsEtiquette etiquette={ligne} archive={Boolean(e.archiveLe)} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : vue === "archivees" ? (
          <EtatVide Icone={Archive} titre="Aucun tag archivé">
            Ceux qui le portent le gardent
          </EtatVide>
        ) : (
          <EtatVide Icone={Tags} titre="Aucun tag pour l’instant">
            Par promotion, intérêt ou statut
          </EtatVide>
        )}
      </section>
    </>
  );
}

function SqueletteTags() {
  return (
    <>
      <div className="grid gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des tags…
        </p>
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-32 @max-[560px]:size-9" />
        </div>
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className={cn(cardVariants({ variant: "cadre" }), "max-w-page-formulaire dark:border-line-strong")} aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <Skeleton className="h-6 w-40 rounded-full" />
            <Skeleton className="h-3 w-44" />
          </div>
        ))}
      </div>
    </>
  );
}
