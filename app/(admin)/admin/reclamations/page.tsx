import { MessageSquareWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import {
  BADGE_STATUT_RECLAMATION,
  delaiTraitement,
  LIBELLES_STATUT_RECLAMATION,
  libelleOrigineReclamation,
} from "@/components/admin/qualiopi/reclamations/libelles";
import { BoutonNouvelleReclamation } from "@/components/admin/qualiopi/reclamations/nouvelle-reclamation";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ilYa } from "@/lib/date-relative";
import { compteursReclamations, type FiltreReclamations, reclamationsAdmin, toutesLesSessions } from "@/lib/qualiopi/reclamations";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Réclamations" };

const DATE_COMPLETE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type Vue = "a-traiter" | "traitees";

const VUES: { cle: Vue; libelle: string; href: string }[] = [
  { cle: "a-traiter", libelle: "À traiter", href: "/admin/reclamations" },
  { cle: "traitees", libelle: "Traitées", href: "/admin/reclamations?filtre=traitees" },
];

// Réclamations (indicateur 31) : celles des stagiaires (/reclamation) et celles que l'équipe note pour un tiers. Même motif
// que Questions et Livrables : « À traiter » (ouvertes et en cours ensemble, les plus anciennes d'abord, « En cours »
// signalé sur la ligne, avec le délai depuis le dépôt) et « Traitées » (le délai de traitement). Les anciennes adresses
// ?filtre=ouvertes et ?filtre=en-cours mènent à « À traiter ». Le registre d'amélioration continue (/admin/amelioration)
// est lié depuis l'en-tête.
export default function PageReclamations({ searchParams }: PageProps<"/admin/reclamations">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Reclamations searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Reclamations({ searchParams }: Pick<PageProps<"/admin/reclamations">, "searchParams">) {
  await exigerAdmin();
  const vue: Vue = premier((await searchParams).filtre) === "traitees" ? "traitees" : "a-traiter";
  const filtres: FiltreReclamations[] = vue === "traitees" ? ["traitees"] : ["ouvertes", "en-cours"];
  const [compteurs, listes, sessions] = await Promise.all([
    compteursReclamations(),
    Promise.all(filtres.map((f) => reclamationsAdmin(f))),
    toutesLesSessions(),
  ]);
  const reclamations = vue === "traitees" ? listes[0] : listes.flat().toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const nombres: Record<Vue, number> = { "a-traiter": compteurs.ouvertes + compteurs["en-cours"], traitees: compteurs.traitees };
  const maintenant = new Date();

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Réclamations"
        description={
          <>
            Indicateur 31 ·{" "}
            <Link href="/admin/amelioration" className="lien relative cible-tactile text-ink-2">
              Amélioration continue
            </Link>
          </>
        }
        action={<BoutonNouvelleReclamation sessions={sessions.map((s) => ({ id: s.id, libelle: `${s.nom} · ${s.formation.titre}` }))} />}
        filtres={
          <ControleSegmente
            etiquette="Filtrer les réclamations"
            actif={vue}
            elements={VUES.map((v) => ({ valeur: v.cle, libelle: v.libelle, compteur: formaterNombre(nombres[v.cle]), href: v.href }))}
          />
        }
      />

      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
        {reclamations.length ? (
          <ol aria-label={vue === "traitees" ? "Réclamations traitées" : "Réclamations à traiter"}>
            {reclamations.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-t border-line px-ligne py-3.5 first:border-t-0">
                <div className="grid min-w-0 gap-0.5">
                  <Link
                    href={`/admin/reclamations/${r.id}`}
                    className="relative truncate text-sm font-semibold text-ink transition-colors hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
                  >
                    {r.objet}
                  </Link>
                  <p className="texte-meta text-pretty text-ink-3">
                    {r.nom} · {libelleOrigineReclamation(r.origine)}
                    {r.session ? ` · ${r.session.nom}` : null}
                  </p>
                  <p className="texte-meta text-ink-3">
                    <time dateTime={r.createdAt.toISOString()} title={DATE_COMPLETE.format(r.createdAt)}>
                      Déposée {ilYa(r.createdAt, maintenant)}
                    </time>
                    {r.traiteeLe ? ` · traitée ${delaiTraitement(r.createdAt, r.traiteeLe)}` : null}
                    {r._count.ameliorations ? (
                      <>
                        {" "}
                        · <span className="donnee">{formaterNombre(r._count.ameliorations)}</span> action{r._count.ameliorations > 1 ? "s" : ""} d’amélioration
                      </>
                    ) : null}
                  </p>
                </div>
                {/* Le segment dit le statut ; seule l'exception s'écrit : une réclamation déjà prise en main */}
                {r.statut === "EN_COURS" ? <Badge variant={BADGE_STATUT_RECLAMATION[r.statut]}>{LIBELLES_STATUT_RECLAMATION[r.statut]}</Badge> : null}
              </li>
            ))}
          </ol>
        ) : vue === "a-traiter" && compteurs.traitees ? (
          <EtatVide Icone={MessageSquareWarning} titre="Rien à traiter">
            Toutes sont traitées
          </EtatVide>
        ) : vue === "a-traiter" ? (
          <EtatVide Icone={MessageSquareWarning} titre="Aucune réclamation">
            Les stagiaires la font depuis l’aide
          </EtatVide>
        ) : (
          <EtatVide Icone={MessageSquareWarning} titre="Aucune réclamation traitée">
            Elles arriveront ici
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
        Chargement des réclamations…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-10 w-48 rounded-md" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-56 max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-hidden="true">
        {[0, 1].map((i) => (
          <div key={i} className="grid gap-2 border-t border-line px-ligne py-4 first:border-t-0">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-3.5 w-48" />
          </div>
        ))}
      </Card>
    </>
  );
}
