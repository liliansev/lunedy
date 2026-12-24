import { Download, Link2, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CorrectionAtelier } from "@/components/admin/correction-atelier";
import { EntetePage } from "@/components/admin/entete-page";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { depotsAdmin } from "@/lib/atelier";
import { ilYa } from "@/lib/date-relative";
import { prisma } from "@/lib/db";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { exigerAdmin } from "@/lib/session";
import { dateInsecable, formaterNombre } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Livrables" };

// Date complète en infobulle de la date relative (« il y a 3 jours » : une seule écriture dans « À traiter »).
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
  { cle: "a-corriger", libelle: "À corriger", href: "/admin/ateliers" },
  { cle: "corriges", libelle: "Corrigés", href: "/admin/ateliers?filtre=corriges" },
] as const;

export default function PageAteliers({ searchParams }: PageProps<"/admin/ateliers">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Depots searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Depots({ searchParams }: Pick<PageProps<"/admin/ateliers">, "searchParams">) {
  await exigerAdmin();
  const filtre = premier((await searchParams).filtre) === "corriges" ? "corriges" : "a-corriger";
  const { compteurs, depots } = await depotsAdmin(filtre);
  // depotsAdmin rend des dates déjà écrites (« 28 octobre à 02:20 ») ; la date relative demande les instants.
  // TODO : les lire directement dans depotsAdmin (lib/atelier.ts, hors de cette passe) et retirer cette lecture.
  const instants = new Map(
    (await prisma.depotAtelier.findMany({ where: { id: { in: depots.map((d) => d.id) } }, select: { id: true, createdAt: true, corrigeLe: true } })).map(
      (d) => [d.id, d],
    ),
  );
  const maintenant = new Date();
  const quand = (date: Date) => ({ texte: ilYa(date, maintenant), titre: DATE_COMPLETE.format(date), iso: date.toISOString() });

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Livrables"
        filtres={
          <ControleSegmente
            etiquette="Filtrer les livrables"
            actif={filtre}
            elements={FILTRES.map((f) => ({ valeur: f.cle, libelle: f.libelle, compteur: formaterNombre(compteurs[f.cle]), href: f.href }))}
          />
        }
      />

      {depots.length ? (
        <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
          <ol aria-label={filtre === "a-corriger" ? "Livrables à corriger" : "Livrables corrigés"}>
            {depots.map((d) => {
              const instant = instants.get(d.id);
              const depose = instant ? quand(instant.createdAt) : null;
              const corrige = instant?.corrigeLe ? quand(instant.corrigeLe) : null;
              return (
                // Colonne bornée (minmax(0,1fr)) : une adresse longue (lien Drive) se coupe en « … » au lieu d'élargir la carte.
                <li
                  key={d.id}
                  className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-line px-ligne py-4 first:border-t-0 @min-[880px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @min-[880px]:gap-6"
                >
                  <div className="grid min-w-0 grid-cols-[28px_minmax(0,1fr)] content-start gap-3">
                    <Avatar size="sm" aria-hidden="true">
                      <AvatarFallback className={teinteAvatar(d.eleve.nom)}>{initiales(d.eleve.nom)}</AvatarFallback>
                    </Avatar>
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <Link
                          href={`/admin/eleves/${d.eleve.id}`}
                          className="relative cible-tactile text-sm font-medium transition-colors hover:text-accent-text"
                        >
                          {d.eleve.nom}
                        </Link>
                        {depose ? (
                          <time dateTime={depose.iso} title={depose.titre} className="texte-meta text-ink-3">
                            déposé {depose.texte}
                          </time>
                        ) : (
                          <span className="texte-meta text-ink-3">déposé le {dateInsecable(d.date)}</span>
                        )}
                      </div>
                      <p className="texte-meta text-ink-2">
                        <Link
                          href={d.lienLecon}
                          className="relative inline-block cible-tactile transition-colors hover:text-accent-text hover:underline hover:decoration-primary/35 hover:underline-offset-3"
                        >
                          {d.formation} › {d.lecon}
                        </Link>
                      </p>
                      {d.fichier ? (
                        <a
                          href={`/api/ateliers/depots/${d.id}/fichier`}
                          className="lien relative inline-flex cible-tactile w-fit max-w-full items-center gap-2 text-sm font-medium"
                        >
                          <Download className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{d.fichier}</span>
                        </a>
                      ) : null}
                      {d.lien ? (
                        <a
                          href={d.lien}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="lien relative inline-flex cible-tactile w-fit max-w-full items-center gap-2 text-sm"
                        >
                          <Link2 className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{d.lien}</span>
                          <span className="sr-only"> (nouvel onglet)</span>
                        </a>
                      ) : null}
                      {d.message ? (
                        <p className="max-w-texte rounded-md bg-surface-2 px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line text-ink-2">
                          {d.message}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid min-w-0 content-start gap-2">
                    <CorrectionAtelier
                      depotId={d.id}
                      eleve={d.eleve.nom}
                      initiale={d.correction}
                      envoyeLe={corrige ?? (d.corrigeLe ? { texte: `le ${dateInsecable(d.corrigeLe)}`, titre: d.corrigeLe, iso: "" } : null)}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      ) : (
        // Même conteneur que la liste (cadre de 18 px) : la page ne change pas de forme quand elle se vide.
        <Card variant="cadre" className="dark:border-line-strong">
          {/* Pas de bouton vers l'autre segment : il est juste au-dessus. */}
          {filtre === "a-corriger" && compteurs.corriges ? (
            <EtatVide Icone={Wrench} titre="Tout est corrigé">
              Aucun livrable en attente
            </EtatVide>
          ) : filtre === "a-corriger" ? (
            <EtatVide Icone={Wrench} titre="Rien à corriger">
              Les livrables arriveront ici
            </EtatVide>
          ) : (
            <EtatVide Icone={Wrench} titre="Aucun livrable corrigé">
              Vos retours arriveront ici
            </EtatVide>
          )}
        </Card>
      )}
    </>
  );
}

// Aux formes de la liste des livrables : carte cadre (18 px, filet seul).
function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des livrables…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="-mb-1.5 h-[38px] w-64 max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="grid gap-4 border-t border-line px-ligne py-4 first:border-t-0 @min-[880px]:grid-cols-2">
            <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
              <Skeleton className="size-7 rounded-full" />
              <div className="grid gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-64" />
              </div>
            </div>
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
        ))}
      </Card>
    </>
  );
}
