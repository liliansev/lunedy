import { Lightbulb } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ListeSujets, type Quand } from "@/components/admin/sujets/liste-sujets";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ilYa } from "@/lib/date-relative";
import { SUJETS_PAR_PAGE, sujetsAdmin } from "@/lib/liens";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Sujets proposés" };

// Date complète en infobulle de la date relative, comme dans Questions et Livrables.
const DATE_COMPLETE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const FILTRES = [
  { cle: "a-traiter", libelle: "À traiter", href: "/admin/sujets" },
  { cle: "traites", libelle: "Traités", href: "/admin/sujets?filtre=traites" },
] as const;

// Sujets de vidéos proposés par les élèves depuis la page d'aide. Même motif que Questions et Livrables, rangés comme
// elle dans « À traiter » : le contrôle segmenté « À traiter · Traités » avec ses compteurs sous l'en-tête, une ligne
// par sujet, une action par ligne.
export default function PageSujets({ searchParams }: PageProps<"/admin/sujets">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Sujets searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Sujets({ searchParams }: Pick<PageProps<"/admin/sujets">, "searchParams">) {
  await exigerAdmin();
  const filtre = premier((await searchParams).filtre) === "traites" ? "traites" : "a-traiter";
  const { compteurs, sujets } = await sujetsAdmin(filtre);
  const maintenant = new Date();
  const quand = (date: Date): Quand => ({ texte: ilYa(date, maintenant), titre: DATE_COMPLETE.format(date), iso: date.toISOString() });
  const lignes = sujets.map((s) => ({
    id: s.id,
    texte: s.texte,
    auteur: s.user ? { id: s.user.id, nom: s.user.name } : null,
    propose: quand(s.createdAt),
    traite: s.traiteeLe ? quand(s.traiteeLe) : null,
  }));

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Sujets proposés"
        filtres={
          <ControleSegmente
            etiquette="Filtrer les sujets"
            actif={filtre}
            elements={FILTRES.map((f) => ({ valeur: f.cle, libelle: f.libelle, compteur: formaterNombre(compteurs[f.cle]), href: f.href }))}
          />
        }
      />

      {/* Même conteneur plein ou vide (cadre de 18 px) : la page ne change pas de forme quand elle se vide. */}
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
        {lignes.length ? (
          <>
            <ListeSujets sujets={lignes} segment={filtre} />
            {compteurs[filtre] > SUJETS_PAR_PAGE ? (
              <p className="texte-meta border-t border-line px-ligne py-3 text-ink-3">
                Les {formaterNombre(SUJETS_PAR_PAGE)} plus récents sont affichés{FINE}; les autres restent en base.
              </p>
            ) : null}
          </>
        ) : filtre === "a-traiter" && compteurs.traites ? (
          <EtatVide Icone={Lightbulb} titre="Tout est traité">
            Aucun sujet en attente
          </EtatVide>
        ) : filtre === "a-traiter" ? (
          <EtatVide Icone={Lightbulb} titre="Aucun sujet pour l’instant">
            Les élèves les proposent depuis la page d’aide
          </EtatVide>
        ) : (
          <EtatVide Icone={Lightbulb} titre="Aucun sujet traité">
            Ceux que vous traitez arriveront ici
          </EtatVide>
        )}
      </Card>
    </>
  );
}

// Aux formes de la page : titre, contrôle segmenté, deux lignes dans le cadre.
function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des sujets…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="-mb-1.5 h-[38px] w-56 max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="grid gap-2 border-t border-line px-ligne py-4 first:border-t-0">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </Card>
    </>
  );
}
