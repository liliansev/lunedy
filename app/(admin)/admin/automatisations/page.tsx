import { Workflow, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import { InterrupteurAutomatisation, SanteAutomatisation } from "@/components/admin/workflow/commun";
import { citer, quandParis } from "@/components/admin/workflow/format";
import { MenuAutomatisation, NouvelleAutomatisation } from "@/components/admin/workflow/liste";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Etiquette } from "@/components/etiquette";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type AutomatisationListe, etiquetteDuFiltre, listerAutomatisations } from "@/lib/automatisations-admin";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Automatisations" };

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Page fiche (1 240 px) : la liste des automatisations, puis leur toile.
export default function PageAutomatisations({ searchParams }: PageProps<"/admin/automatisations">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteAutomatisations />}>
        <Automatisations searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const STATUT_EXECUTION: Record<string, string> = {
  EN_COURS: "en cours",
  EN_ATTENTE: "en attente",
  TERMINEE: "terminée",
  ECHEC: "en échec",
  ARRETEE: "arrêtée",
};

// Automatisations (lib/automatisations.ts), à la manière de Circle : une ligne par automatisation (nom, étapes,
// déclencheur, dernière exécution, nombre d'exécutions, santé, actif), qui ouvre sa toile. `?etiquette=<id>` (un tag,
// modèle Etiquette ; `tag` désigne un groupe d'accès dans l'admin) : seulement celles qui utilisent ce tag (déclencheur,
// audience, exclusions, étapes), rappelé par une pastille « Tag : X » qui retire le filtre ; un tag inconnu laisse la
// liste entière. La page Tags y renvoie.
async function Automatisations({ searchParams }: Pick<PageProps<"/admin/automatisations">, "searchParams">) {
  await exigerAdmin();
  const brut = (await searchParams).etiquette;
  const [toutes, filtre] = await Promise.all([listerAutomatisations(), etiquetteDuFiltre(typeof brut === "string" ? brut : "")]);
  const automatisations = filtre ? toutes.filter((a) => a.etiquettes.includes(filtre.id)) : toutes;
  const actives = toutes.filter((a) => a.active).length;

  return (
    <>
      <EntetePage
        titre="Automatisations"
        total={toutes.length}
        unite={
          !actives
            ? "au total, aucune active"
            : actives === toutes.length
              ? `active${actives > 1 ? "s" : ""}`
              : `dont ${formaterNombre(actives)} active${actives > 1 ? "s" : ""}`
        }
        // Liste vide : l'état vide porte la seule action
        action={toutes.length ? <NouvelleAutomatisation enTete /> : null}
        description="Des actions qui se lancent toutes seules"
        filtres={
          filtre ? (
            <>
              {/* Pastille du filtre en cours : un clic le retire (lien vers la liste entière) */}
              <Link
                href="/admin/automatisations"
                aria-label={`Retirer le filtre Tag${FINE}: ${filtre.nom}`}
                className={cn(buttonVariants({ variant: "outline" }), "h-[38px] max-w-full min-w-0 gap-2 px-3 font-normal")}
              >
                <span className="text-ink-3">Tag{FINE}:</span>
                <Etiquette nom={filtre.nom} couleur={filtre.couleur} className="min-w-0 overflow-hidden" />
                <X className="text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <p className="texte-meta text-ink-3">
                <span className="donnee text-ink-2">{formaterNombre(automatisations.length)}</span> {automatisations.length > 1 ? "l’utilisent" : "l’utilise"}
              </p>
            </>
          ) : null
        }
      />

      {!toutes.length ? (
        <section aria-label="Automatisations" className={CADRE}>
          <EtatVide Icone={Workflow} titre="Aucune automatisation pour l’instant" action={<NouvelleAutomatisation />}>
            Ex.{FINE}: une formation terminée donne Alumni
          </EtatVide>
        </section>
      ) : automatisations.length ? (
        <section aria-label="Automatisations" className={CADRE}>
          <ul className="grid">
            {automatisations.map((a) => (
              <Ligne key={a.id} a={a} />
            ))}
          </ul>
        </section>
      ) : (
        <section aria-label="Automatisations" className={CADRE}>
          <EtatVide
            Icone={Workflow}
            titre="Aucune n’utilise ce tag"
            action={
              <Link href="/admin/automatisations" className={buttonVariants({ variant: "outline" })}>
                Voir toutes les automatisations
              </Link>
            }
          >
            Ni en déclencheur, ni en audience, ni en étape
          </EtatVide>
        </section>
      )}
    </>
  );
}

// Une ligne : toute la ligne mène à la toile (lien étendu) ; l'interrupteur, le menu et les liens restent cliquables
// au-dessus.
function Ligne({ a }: { a: AutomatisationListe }) {
  const cite = citer(a);
  // L'interrupteur à droite dit déjà active ou non : un mot d'état seulement quand il ajoute une information (2026-11-13).
  // Inactive avec des membres en route : en pause (ils reprennent à la réactivation) ; sans déclencheur ni étape : brouillon.
  const etat = a.active ? null : a.executions.enCours ? (
    <Etat ton="attention">En pause</Etat>
  ) : a.declencheur || a.etapes.length ? null : (
    <Etat ton="creux">Brouillon</Etat>
  );
  const aCompleter = a.etapes.filter((e) => !e.complete).length;
  const derniere = a.derniereExecution;
  const executions = `${formaterNombre(a.executions.total)}${INSECABLE}exécution${a.executions.total > 1 ? "s" : ""}`;
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-line px-4 py-3.5 transition-colors last:border-b-0 hover:bg-hover/60">
      <div className={cn("grid min-w-0 gap-1.5", !a.active && "text-ink-2")}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            href={`/admin/automatisations/${a.id}`}
            className="min-w-0 font-semibold text-ink after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-primary/35 hover:underline-offset-3"
          >
            {a.nom ?? a.libelle}
          </Link>
          {etat}
        </div>
        <p className="text-sm text-ink-2">{a.resumeDeclencheur}</p>
        {/* Trois rangées au plus (2026-11-13) : nom et état, déclencheur, puis une méta courte où les étapes sont un
            compte (la toile les montre) ; ordinateur : la phrase entière, téléphone : les comptes et la date */}
        <p className="texte-meta text-ink-3">
          {a.etapes.length ? (
            <>
              <span className="donnee">{formaterNombre(a.etapes.length)}</span> étape{a.etapes.length > 1 ? "s" : ""}
              {aCompleter ? (
                <span className="text-warn-text">
                  {" "}
                  (<span className="donnee">{formaterNombre(aCompleter)}</span> à compléter)
                </span>
              ) : null}
            </>
          ) : (
            "Aucune étape"
          )}
          {" · "}
          {derniere ? (
            <>
              {/* Au téléphone, la date garde un mot qui la nomme et ne se coupe pas */}
              <span className="@max-[560px]:hidden">Dernière exécution le </span>
              <span className="whitespace-nowrap">
                <span className="@min-[560px]:hidden">Dernière le </span>
                <span className="donnee">{quandParis(derniere.le)}</span>
              </span>
              <span className="@max-[560px]:hidden">, {STATUT_EXECUTION[derniere.statut] ?? derniere.statut}</span>
            </>
          ) : (
            "Jamais exécutée"
          )}
          {" · "}
          {executions}
          {a.executions.enCours && a.active ? <span className="@max-[560px]:hidden">{` dont ${formaterNombre(a.executions.enCours)} en cours`}</span> : null}
        </p>
        <SanteAutomatisation a={a} pause={false} />
      </div>
      <div className="relative z-10 flex items-center gap-1">
        <InterrupteurAutomatisation id={a.id} active={a.active} libelle={cite} />
        <MenuAutomatisation id={a.id} cite={cite} membresEnCours={a.executions.enCours} apres="rafraichir" />
      </div>
    </li>
  );
}

function SqueletteAutomatisations() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3" aria-busy="true">
        <div className="grid gap-2">
          <p className="sr-only" role="status">
            Chargement des automatisations…
          </p>
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-10 w-56 @max-[560px]:w-11" />
      </div>
      <div className={CADRE} aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3.5 border-b border-line px-4 py-3.5">
            <div className="grid gap-2">
              <Skeleton className="h-5 w-64 max-w-full" />
              <Skeleton className="h-4 w-80 max-w-full" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
            <Skeleton className="h-[22px] w-[38px] rounded-full" />
          </div>
        ))}
      </div>
    </>
  );
}
