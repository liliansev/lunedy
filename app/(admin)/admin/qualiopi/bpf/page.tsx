import { ArrowLeft, ChevronDown, Download, Info, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ChoixExercice } from "@/components/admin/qualiopi/bpf/choix-exercice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type Bpf, bilanPedagogiqueFinancier, exerciceParDefaut, exercicesDisponibles, type LigneStagiaires } from "@/lib/qualiopi/bpf";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Bilan pédagogique et financier" };

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");
const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euros = (centimes: number) => EUROS.format(Math.round(centimes / 100));
const HEURES = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const heures = (h: number) => `${HEURES.format(h)}${INSECABLE}h`;
const enClair = (stagiaires: number, h: number) => `${formaterNombre(stagiaires)}${INSECABLE}${stagiaires > 1 ? "stagiaires" : "stagiaire"} · ${heures(h)}`;

// Bilan pédagogique et financier (Cerfa n° 10443*17) : cadres que la plateforme sait calculer pour un exercice, export
// CSV, inscriptions à compléter, et ce qui reste à remplir à la main (lib/qualiopi/bpf.ts).
export default function PageBpf({ searchParams }: PageProps<"/admin/qualiopi/bpf">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-4 py-contenu sm:px-5">
      <Link href="/admin/qualiopi" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Tableau Qualiopi
      </Link>
      <Suspense fallback={<SqueletteBpf />}>
        <Bilan searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Bilan({ searchParams }: Pick<PageProps<"/admin/qualiopi/bpf">, "searchParams">) {
  await exigerAdmin();
  await connection();
  const demande = Number(premier((await searchParams).exercice));
  const annees = await exercicesDisponibles();
  const exercice = Number.isInteger(demande) && annees.includes(demande) ? demande : exerciceParDefaut();
  const b = await bilanPedagogiqueFinancier(exercice);

  return (
    <>
      <EntetePage titre="Bilan pédagogique et financier" description={`Cerfa n°${INSECABLE}10443*17 · année civile`} />
      {/* L'exercice d'abord, puis son export : le bouton dit l'année qu'il télécharge */}
      <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <ChoixExercice exercice={exercice} annees={annees} />
          <a href={`/admin/qualiopi/bpf/export?exercice=${exercice}`} className={buttonVariants()}>
            <Download data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            {`Exporter ${exercice}`}
            <span className="sr-only"> en CSV</span>
          </a>
        </div>
        <p className="texte-meta text-ink-3">
          <span className="donnee text-ink-2">{formaterNombre(b.retenues)}</span> {b.retenues > 1 ? "inscriptions" : "inscription"} sur l’exercice
        </p>
      </div>

      <Alert variant="info">
        <Info strokeWidth={1.75} aria-hidden="true" />
        <AlertDescription>
          À recopier dans Mon Activité Formation. Les montants viennent des tarifs saisis, pas de votre comptabilité{FINE}: rapprochez-les de vos factures.
        </AlertDescription>
      </Alert>

      {b.incompletes.length ? <Incompletes b={b} /> : null}

      <Section titre="Origine des produits" cadre="Cadre C" detail={b.horsTaxes ? "montants hors taxes" : "montants TTC"}>
        {b.horsTaxes ? null : (
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Mention de TVA non renseignée{FINE}: montants TTC.{" "}
              <Link href="/admin/reglages/organisme" className="font-medium text-ink underline decoration-primary/35 underline-offset-2">
                La renseigner
              </Link>
            </AlertDescription>
          </Alert>
        )}
        <ul className={CADRE} aria-label="Cadre C, origine des produits">
          {b.produits.lignes
            .filter((l) => l.centimes)
            .map((l) => (
              <Ligne key={l.cle} ligne={l.ligne} libelle={l.libelle} note={l.note} valeurs={[euros(l.centimes)]} montant />
            ))}
          <Ligne ligne="2" libelle="Total des organismes gestionnaires des fonds (a à h)" valeurs={[euros(b.produits.totalOrganismes)]} montant fort />
          {b.produits.nonClasses ? (
            <Ligne ligne="?" libelle={`Financement «${FINE}Autre${FINE}», à ranger à la main`} valeurs={[euros(b.produits.nonClasses)]} montant />
          ) : null}
          <Ligne ligne="Total" libelle="Produits calculés" valeurs={[euros(b.produits.total)]} montant fort />
          <LignesAZero lignes={b.produits.lignes.filter((l) => !l.centimes)} />
        </ul>
        {b.produits.sansTarif ? (
          <p className="texte-meta text-warn-text">
            <span className="donnee">{formaterNombre(b.produits.sansTarif)}</span>{" "}
            {b.produits.sansTarif > 1 ? "inscriptions sans tarif ne sont" : "inscription sans tarif n’est"} pas comptée{b.produits.sansTarif > 1 ? "s" : ""}
          </p>
        ) : null}
      </Section>

      <Section titre="Type de stagiaires" cadre="Cadre F-1" detail="heures réalisées sur l’exercice">
        <TableauStagiaires
          lignes={b.stagiaires.lignes}
          total={b.stagiaires.total}
          avant={
            b.stagiaires.aPreciser.stagiaires ? (
              <Ligne
                ligne="?"
                libelle="À classer (catégorie à préciser)"
                valeurs={[formaterNombre(b.stagiaires.aPreciser.stagiaires), heures(b.stagiaires.aPreciser.heures)]}
                mobile={enClair(b.stagiaires.aPreciser.stagiaires, b.stagiaires.aPreciser.heures)}
              />
            ) : null
          }
        />
        <p className="texte-meta text-ink-3">
          {b.distance.stagiaires
            ? `En tout ou partie à distance${FINE}: oui, ${formaterNombre(b.distance.stagiaires)} ${b.distance.stagiaires > 1 ? "stagiaires" : "stagiaire"}`
            : `Aucune formation à distance sur l’exercice`}
          {b.sansHeure ? ` · ${formaterNombre(b.sansHeure)} sans heure réalisée, non compté${b.sansHeure > 1 ? "s" : ""}` : ""}
        </p>
      </Section>

      <Section titre="Objectif général des prestations" cadre="Cadre F-3" detail="selon la certification des fiches">
        <TableauStagiaires lignes={b.objectifs.lignes} total={b.objectifs.total} />
      </Section>

      <Section titre="Spécialités de formation" cadre="Cadre F-4" detail="code à choisir dans la notice">
        <ul className={CADRE} aria-label="Cadre F-4, formations de l’exercice">
          {b.specialites.length ? <EnteteColonnes /> : null}
          {b.specialites.length ? (
            b.specialites.map((s) => (
              <Ligne
                key={s.formation}
                ligne="Code"
                libelle={typographie(s.formation)}
                note={s.certification ? typographie(s.certification) : undefined}
                valeurs={[formaterNombre(s.stagiaires), heures(s.heures)]}
                mobile={enClair(s.stagiaires, s.heures)}
              />
            ))
          ) : (
            <li className="px-ligne py-4 texte-meta text-ink-3">Aucun stagiaire sur l’exercice</li>
          )}
        </ul>
      </Section>

      <Section titre="À remplir vous-même">
        <ul className={cn(CADRE, "grid gap-2 px-ligne py-3.5 text-sm text-ink-2")}>
          {[
            { cadres: "A et B", texte: "Identification et exercice comptable (s’il n’est pas l’année civile, les chiffres sont à reprendre)" },
            {
              cadres: "C",
              texte: "Pouvoirs publics (lignes 3 à 6 et 8), autres organismes de formation (10), autres produits (11), part du chiffre d’affaires",
            },
            { cadres: "D", texte: "Charges, salaires des formateurs, achats de prestations" },
            { cadres: "E", texte: "Personnes qui dispensent des heures de formation et leurs heures" },
            { cadres: "F-2 et G", texte: "Formations confiées à un autre organisme ou reçues en sous-traitance" },
            { cadres: "F-3", texte: "Niveau des certifications RNCP, CQP hors répertoire, bilans de compétences, VAE" },
            { cadres: "F-4", texte: "Code de spécialité (nomenclature de la notice) de chaque formation" },
          ].map((t) => (
            <li key={t.cadres} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
              <span className="texte-meta font-medium text-ink-3">{t.cadres}</span>
              <span className="text-pretty">{t.texte}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

// Un cadre du Cerfa : le titre, puis sa clé (« Cadre C ») et sa précision en ligne de méta, jamais au-dessus du titre
function Section({ titre, cadre, detail, children }: { titre: string; cadre?: string; detail?: string; children: ReactNode }) {
  return (
    <section className="grid gap-3" aria-label={cadre ? `${cadre}, ${titre}` : titre}>
      <div className="grid gap-1">
        <h2 className="titre-section">{titre}</h2>
        {cadre ? (
          <p className="texte-meta text-ink-3">
            <span className="font-medium text-ink-2">{cadre}</span>
            {detail ? ` · ${detail}` : null}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

// Une case du Cerfa : repère de ligne, libellé (et sa remarque), une ou deux valeurs
function Ligne({
  ligne,
  libelle,
  note,
  valeurs,
  mobile,
  montant = false,
  fort = false,
}: {
  ligne: string;
  libelle: ReactNode;
  note?: ReactNode;
  valeurs: string[];
  // Au téléphone, sans en-tête de colonnes : les valeurs dites en clair (« 5 stagiaires · 62,25 h »)
  mobile?: string;
  montant?: boolean;
  fort?: boolean;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[2.75rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 border-t border-line px-ligne py-3 first:border-t-0 [[aria-hidden]+&]:border-t-0 @min-[560px]:grid-cols-[3.25rem_minmax(0,1fr)_auto]",
        fort && "bg-surface-2",
      )}
    >
      <span className="texte-meta font-medium text-ink-3">{ligne}</span>
      <span className="grid min-w-0 gap-0.5">
        <span className={cn("text-sm text-pretty", fort ? "font-semibold text-ink" : "text-ink")}>{libelle}</span>
        {note ? <span className="texte-meta text-pretty text-ink-3">{note}</span> : null}
      </span>
      {mobile ? (
        <span className={cn("col-start-2 text-sm tabular-nums @min-[560px]:hidden", fort ? "font-semibold text-ink" : "text-ink-2")}>{mobile}</span>
      ) : null}
      <span className={cn("col-start-2 gap-4 @min-[560px]:col-start-3 @min-[560px]:flex @min-[560px]:justify-end", mobile ? "hidden" : "flex")}>
        {valeurs.map((v, i) => (
          <span
            key={i}
            className={cn(
              "text-sm whitespace-nowrap @min-[560px]:min-w-20 @min-[560px]:text-right",
              montant ? "tabular-nums" : "donnee",
              fort ? "font-semibold text-ink" : "text-ink-2",
            )}
          >
            {v}
          </span>
        ))}
      </span>
    </li>
  );
}

// En-tête des colonnes Stagiaires et Heures, dès 560 px (en dessous, chaque ligne dit ses valeurs en clair)
function EnteteColonnes() {
  return (
    <li
      className="hidden grid-cols-[3.25rem_minmax(0,1fr)_auto] gap-x-3 border-b border-line px-ligne py-2.5 texte-meta font-medium text-ink-3 @min-[560px]:grid"
      aria-hidden="true"
    >
      <span>Ligne</span>
      <span>Intitulé</span>
      <span className="flex gap-4">
        <span className="min-w-20 text-right">Stagiaires</span>
        <span className="min-w-20 text-right">Heures</span>
      </span>
    </li>
  );
}

function TableauStagiaires({ lignes, total, avant }: { lignes: LigneStagiaires[]; total: { stagiaires: number; heures: number }; avant?: ReactNode }) {
  return (
    <ul className={CADRE}>
      <EnteteColonnes />
      {lignes
        .filter((l) => l.stagiaires || l.heures)
        .map((l) => (
          <Ligne
            key={l.cle}
            ligne={l.ligne}
            libelle={l.libelle}
            note={l.note}
            valeurs={[formaterNombre(l.stagiaires), heures(l.heures)]}
            mobile={enClair(l.stagiaires, l.heures)}
          />
        ))}
      {avant}
      <Ligne
        ligne="Total"
        libelle="Stagiaires et heures"
        valeurs={[formaterNombre(total.stagiaires), heures(total.heures)]}
        mobile={enClair(total.stagiaires, total.heures)}
        fort
      />
      <LignesAZero lignes={lignes.filter((l) => !l.stagiaires && !l.heures)} />
    </ul>
  );
}

// Les cases du Cerfa à zéro : rangées sous leur nombre, elles se recopient sans rien chercher
function LignesAZero({ lignes }: { lignes: { cle: string; ligne: string; libelle: string }[] }) {
  if (!lignes.length) return null;
  return (
    <li className="border-t border-line">
      <details className="group/zero">
        <summary className="anneau-dedans flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-ligne text-sm text-ink-2 hover:bg-hover [&::-webkit-details-marker]:hidden">
          <span>
            {lignes.length > 1 ? "Lignes à zéro" : "Ligne à zéro"} <span className="text-ink-3 tabular-nums">{lignes.length}</span>
          </span>
          <ChevronDown className="size-[18px] flex-none text-ink-3 transition-transform group-open/zero:rotate-180" strokeWidth={1.75} aria-hidden="true" />
        </summary>
        <ul>
          {lignes.map((l) => (
            <li
              key={l.cle}
              className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-baseline gap-x-3 border-t border-line px-ligne py-2 text-sm text-ink-2 @min-[560px]:grid-cols-[3.25rem_minmax(0,1fr)]"
            >
              <span className="texte-meta text-ink-3">{l.ligne}</span>
              <span className="text-pretty">{l.libelle}</span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

function Incompletes({ b }: { b: Bpf }) {
  return (
    <section className="grid gap-3" aria-labelledby="titre-incompletes">
      <Alert variant="attention">
        <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
        <AlertTitle id="titre-incompletes">
          {formaterNombre(b.incompletes.length)} {b.incompletes.length > 1 ? "inscriptions à compléter" : "inscription à compléter"}
        </AlertTitle>
        <AlertDescription>Sans tarif ou sans catégorie, elles manquent aux cadres C et F-1.</AlertDescription>
      </Alert>
      <ul className={CADRE} aria-label="Inscriptions à compléter">
        {b.incompletes.map((i) => (
          <li key={i.id} className="border-t border-line first:border-t-0">
            <Link
              href={`/admin/sessions/${i.sessionId}?inscription=${i.id}`}
              className="anneau-dedans grid gap-0.5 px-ligne py-3 transition-colors hover:bg-hover focus-visible:bg-hover"
            >
              <span className="text-sm font-semibold text-ink">{i.nom}</span>
              <span className="texte-meta text-ink-3">
                {typographie(i.formation)} · {typographie(i.session)}
              </span>
              <span className="texte-meta text-warn-text">
                Manque{FINE}: {i.manques.join(", ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SqueletteBpf() {
  return (
    <>
      <p className="sr-only" role="status">
        Calcul du bilan pédagogique et financier…
      </p>
      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-9 w-44" aria-hidden="true" />
      {[6, 7, 7].map((n, i) => (
        <div key={i} className="grid gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-48" />
          <div className={cn(CADRE, "grid gap-0")}>
            {Array.from({ length: n }, (_, j) => (
              <Skeleton key={j} className="m-3 h-5" />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
