import { Binoculars, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { BADGE_STATUT_AMELIORATION, LIBELLES_STATUT_AMELIORATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { BoutonNouvelleVeille, MenuVeille } from "@/components/admin/qualiopi/veille/formulaire-veille";
import { INDICATEUR_VEILLE, LIBELLES_TYPE_VEILLE } from "@/components/admin/qualiopi/veille/libelles";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { partiesParis } from "@/lib/heure-paris";
import { FILTRES_VEILLE, type FiltreVeille, journalVeille, lireFiltreVeille } from "@/lib/qualiopi/veille";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";
import { TYPES_VEILLE } from "@/lib/validations/qualiopi";

export const metadata: Metadata = { title: "Veille" };

const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const cle = (t: (typeof TYPES_VEILLE)[number]) => Object.entries(FILTRES_VEILLE).find(([, v]) => v === t)?.[0] as FiltreVeille;

// Journal de veille (indicateurs 23 réglementaire, 24 métiers et compétences, 25 pédagogie et outils) : chaque entrée dit
// sa source, ce que l'organisme en retient et ce que ça change ; une action d'amélioration peut en naître (registre de
// l'indicateur 32). Filtre par type dans l'adresse (?type=metiers) ; sous un filtre, la ligne de contexte dit l'indicateur
// et l'ancienneté de la dernière entrée (plus de 12 mois : l'indicateur n'est plus prouvé).
export default function PageVeille({ searchParams }: PageProps<"/admin/veille">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Journal searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Journal({ searchParams }: Pick<PageProps<"/admin/veille">, "searchParams">) {
  await exigerAdmin();
  const filtre = lireFiltreVeille(premier((await searchParams).type));
  const { entrees, compteurs, dernieres, anciennes } = await journalVeille(filtre);
  const total = TYPES_VEILLE.reduce((n, t) => n + compteurs[t], 0);
  const typeFiltre = filtre ? FILTRES_VEILLE[filtre] : null;
  const derniere = typeFiltre ? dernieres[typeFiltre] : null;
  const ancienne = typeFiltre ? anciennes[typeFiltre] : false;

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Veille"
        description={
          typeFiltre ? (
            <>
              Indicateur {INDICATEUR_VEILLE[typeFiltre]}
              {derniere ? (
                <span className={ancienne ? "font-medium text-warn-text" : undefined}>
                  {` ·${INSECABLE}`}dernière entrée le {JOUR.format(derniere)}
                  {ancienne ? `, plus de 12${INSECABLE}mois` : ""}
                </span>
              ) : null}
            </>
          ) : (
            "Indicateurs 23, 24 et 25 · ce que vous suivez et ce que vous en tirez"
          )
        }
        action={<BoutonNouvelleVeille type={typeFiltre ?? "REGLEMENTAIRE"}>Nouvelle entrée</BoutonNouvelleVeille>}
        filtres={
          <ControleSegmente
            etiquette="Filtrer par type de veille"
            actif={filtre ?? "toutes"}
            elements={[
              { valeur: "toutes", libelle: "Toutes", compteur: formaterNombre(total), href: "/admin/veille" },
              ...TYPES_VEILLE.map((t) => ({
                valeur: cle(t),
                libelle: LIBELLES_TYPE_VEILLE[t],
                compteur: formaterNombre(compteurs[t]),
                href: `/admin/veille?type=${cle(t)}`,
              })),
            ]}
          />
        }
      />

      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
        {entrees.length ? (
          <ul aria-label="Entrées de veille">
            {entrees.map((e) => {
              const resume = e.retenu.length > 60 ? `${e.retenu.slice(0, 60)}…` : e.retenu;
              return (
                <li
                  key={e.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-t border-line px-ligne py-3.5 first:border-t-0"
                >
                  <div className="grid min-w-0 gap-1">
                    <p className="text-sm text-pretty whitespace-pre-line text-ink">{e.retenu}</p>
                    {e.suite ? (
                      <p className="text-sm text-pretty whitespace-pre-line text-ink-2">
                        <span className="font-medium text-ink">Ce que ça change{FINE}: </span>
                        {e.suite}
                      </p>
                    ) : null}
                    {/* Méta : le type seulement sous « Toutes », la date, la source (lien s'il y en a un), puis l'action
                        d'amélioration née de l'entrée et son statut */}
                    <p className="texte-meta text-ink-3">
                      {[
                        typeFiltre ? null : <span key="type">{LIBELLES_TYPE_VEILLE[e.type]}</span>,
                        <span key="date">{JOUR.format(e.date)}</span>,
                        e.lien ? (
                          <a
                            key="source"
                            href={e.lien}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lien relative inline-flex cible-tactile items-center gap-1 text-ink-2"
                          >
                            {e.source}
                            <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
                            <span className="sr-only">(nouvel onglet)</span>
                          </a>
                        ) : (
                          <span key="source">{e.source}</span>
                        ),
                        e.amelioration ? (
                          <span key="action" className="inline-flex items-center gap-1.5">
                            <Link href="/admin/amelioration?origine=veille" className="lien relative cible-tactile text-ink-2">
                              Action d’amélioration
                            </Link>
                            <Badge variant={BADGE_STATUT_AMELIORATION[e.amelioration.statut]} className="align-middle">
                              {LIBELLES_STATUT_AMELIORATION[e.amelioration.statut]}
                            </Badge>
                          </span>
                        ) : null,
                      ]
                        .filter((m) => m !== null)
                        .map((m, k) => (
                          <span key={k}>
                            {k ? ` ·${INSECABLE}` : null}
                            {m}
                          </span>
                        ))}
                    </p>
                  </div>
                  <MenuVeille
                    entree={{
                      id: e.id,
                      type: e.type,
                      date: partiesParis(e.date).jour,
                      source: e.source,
                      lien: e.lien ?? "",
                      retenu: e.retenu,
                      suite: e.suite ?? "",
                      aUneAction: Boolean(e.amelioration),
                    }}
                    resume={resume}
                  />
                </li>
              );
            })}
          </ul>
        ) : total ? (
          <EtatVide Icone={Binoculars} titre="Aucune entrée de ce type">
            Notez la prochaine source que vous suivez
          </EtatVide>
        ) : (
          <EtatVide Icone={Binoculars} titre="Journal vide">
            Notez ce que vous lisez et ce que vous en tirez
          </EtatVide>
        )}
      </Card>
    </>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement du journal de veille…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-8 w-40 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 w-40 rounded-md" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-[34rem] max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-2 border-t border-line px-ligne py-4 first:border-t-0">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-56" />
          </div>
        ))}
      </Card>
    </>
  );
}
