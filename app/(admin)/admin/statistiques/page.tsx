import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronDown, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Fragment, Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ChoixFormation } from "@/components/admin/statistiques/choix-formation";
import { GRILLE_INDICATEURS, Tuile } from "@/components/admin/statistiques/tuile-indicateur";
import { CourbeActiviteDifferee } from "@/components/admin/statistiques/courbe-activite-differee";
import { ControleSegmente } from "@/components/controle-segmente";
import { Card } from "@/components/ui/card";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterDuree } from "@/lib/duree";
import { exigerAdmin } from "@/lib/session";
import { activiteQuotidienne, DEBUT_MESURE, decrochage, formationsSuivies, indicateurs, type JourActivite } from "@/lib/statistiques";
import { dateInsecable, FINE, formaterNombre, guillemets, INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Statistiques" };

const jourCourt = (jour: string) => format(new Date(`${jour}T12:00:00Z`), "d MMM", { locale: fr });
// Décrochage : une seule couleur par graphique. Les barres ordinaires sont neutres (encre 3) dans les deux thèmes ; seule la
// leçon qui décroche est en ambre, son titre en encre 500 (pas de surligneur : jamais sur un moment négatif). Le jaune de
// ce qui avance ne s'y confond plus (NOUVEAU-D-2) : il n'y a plus de jaune ailleurs dans la liste.
const BARRE_NEUTRE = "[&_[data-slot=meter-indicator]]:bg-ink-3";
// Premier jour mesuré, dans l'en-tête (avec l'année) : une période de 30 ou 90 jours peut commencer avant la mesure
const debutMesure = (motif: string) => dateInsecable(format(new Date(`${DEBUT_MESURE}T12:00:00Z`), motif, { locale: fr }));

export default function PageStatistiques({ searchParams }: PageProps<"/admin/statistiques">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-6 px-4 py-contenu sm:px-5">
      <EntetePage titre="Statistiques" description={`Activité mesurée depuis le ${debutMesure("do MMMM yyyy")}`} />
      <Suspense fallback={<Squelette />}>
        <Contenu searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Contenu({ searchParams }: Pick<PageProps<"/admin/statistiques">, "searchParams">) {
  await exigerAdmin();
  await connection();
  const brut = await searchParams;
  const periode = premier(brut.periode) === "90" ? 90 : 30;
  const formations = await formationsSuivies();
  const formationId = formations.find((f) => f.id === premier(brut.formation))?.id ?? formations[0]?.id;
  const [kpis, activite, chute] = await Promise.all([indicateurs(), activiteQuotidienne(periode), formationId ? decrochage(formationId) : null]);
  const adresse = (p: { periode?: number; formation?: string }) => {
    const q = new URLSearchParams();
    if ((p.periode ?? periode) === 90) q.set("periode", "90");
    const f = p.formation ?? formationId;
    if (f && f !== formations[0]?.id) q.set("formation", f);
    return `/admin/statistiques${q.size ? `?${q}` : ""}`;
  };

  // Moyenne et pic sur les jours complets (jusqu'à hier) : le jour en cours est donné à part.
  const jours = activite.jours;
  const total = jours.reduce((n, j) => n + j.actifs, 0);
  const moyenne = (total / Math.max(1, jours.length)).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const pic: JourActivite | null = total ? jours.reduce((a, b) => (b.actifs > a.actifs ? b : a), jours[0]) : null;
  // Vue tableau : par semaine, de la plus récente à la plus ancienne
  const semaines = Array.from({ length: Math.ceil(jours.length / 7) }, (_, i) =>
    jours.slice(Math.max(0, jours.length - (i + 1) * 7), jours.length - i * 7),
  ).filter((s) => s.length);

  return (
    <>
      {/* Bande d'indicateurs : une carte, des tuiles séparées par un filet. Une, deux puis quatre colonnes selon la
          zone de contenu : jamais trois tuiles et une seule (REGRESSION-admin-2). La base de l'évolution est dite une
          fois, au-dessus (2026-11-13), plus dans chaque tuile. */}
      <section aria-labelledby="titre-indicateurs" className="grid gap-2">
        <p id="titre-indicateurs" className="texte-meta text-ink-3">
          7 derniers jours, comparés aux 7{INSECABLE}jours d’avant
        </p>
        <Card className={cn(GRILLE_INDICATEURS, "gap-px bg-line py-0 dark:border-line-strong")}>
          {kpis.map((k) => (
            <Tuile key={k.cle} k={k} />
          ))}
        </Card>
      </section>

      <Card aria-labelledby="titre-activite" role="region" className="gap-4 px-carte py-carte dark:border-line-strong">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 id="titre-activite" className="titre-carte">
              Élèves actifs par jour
            </h2>
            {/* Une ligne : le pic (jour, live) est annoté sur la courbe, le début de la mesure dit dans l'en-tête. */}
            <p className="texte-meta max-w-texte text-ink-3">
              {pic ? (
                <>
                  {/* Moyenne à virgule en Inter à chiffres tabulaires : la virgule de JetBrains Mono se détache (« 14 , 8 ») */}
                  <span className="font-medium text-ink-2 tabular-nums">{moyenne}</span> par jour en moyenne,{" "}
                </>
              ) : (
                "Aucune leçon ouverte, "
              )}
              <span className="donnee text-ink-2">{formaterNombre(activite.aujourdhui)}</span> aujourd’hui
            </p>
          </div>
          {/* La mesure couvre moins de 30 jours : 90 jours montrerait la même courbe. */}
          {!activite.tronque || periode === 90 ? (
            <ControleSegmente
              etiquette="Période"
              actif={String(periode)}
              elements={[30, 90].map((p) => ({ valeur: String(p), libelle: `${p} jours`, href: adresse({ periode: p }) }))}
            />
          ) : null}
        </div>
        <CourbeActiviteDifferee donnees={jours} pic={pic} moyenne={pic ? total / jours.length : null} />
        <Collapsible>
          <CollapsibleTrigger className="cible-tactile texte-meta relative flex w-fit items-center gap-1.5 rounded-sm text-ink-2 transition-colors hover:text-ink">
            Voir les données en tableau
            <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="mt-3 overflow-x-auto rounded-lg border border-line" role="region" tabIndex={0} aria-label="Activité par semaine">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="surtitre bg-surface-2">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Semaine
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                      Moyenne par jour
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Jour le plus actif
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {semaines.map((s) => {
                    const haut = s.reduce((a, b) => (b.actifs > a.actifs ? b : a), s[0]);
                    return (
                      <tr key={s[0].jour} className="border-t border-line">
                        <td className="px-3.5 py-2.5">
                          du {jourCourt(s[0].jour)} au {jourCourt(s.at(-1)!.jour)}
                        </td>
                        <td className="donnee px-3.5 py-2.5 text-right">
                          {(s.reduce((n, j) => n + j.actifs, 0) / s.length).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
                        </td>
                        <td className="px-3.5 py-2.5">
                          {format(new Date(`${haut.jour}T12:00:00Z`), "EEEE d", { locale: fr })} · <span className="donnee">{haut.actifs}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </Card>

      {chute ? (
        <Card aria-labelledby="titre-decrochage" role="region" className="gap-4 px-carte py-carte dark:border-line-strong">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="grid gap-1">
              <h2 id="titre-decrochage" className="titre-carte">
                Part des élèves qui terminent chaque leçon
              </h2>
              <p className="texte-meta text-ink-3">
                {/* Une ligne : la formation se lit dans le choix à droite (ou c'est la seule suivie). */}
                {chute.eleves ? (
                  <>
                    <span className="donnee text-ink-2">{formaterNombre(chute.eleves)}</span> élève{chute.eleves > 1 ? "s" : ""} avec un accès actif
                  </>
                ) : (
                  "Aucun élève n’a encore d’accès actif"
                )}
              </p>
            </div>
            {formations.length > 1 && formationId ? (
              <ChoixFormation actuelle={formationId} formations={formations.map((f) => ({ id: f.id, titre: f.titre, href: adresse({ formation: f.id }) }))} />
            ) : null}
          </div>

          {chute.modules.length ? (
            // Le module de la plus forte chute est déplié d'office ; sans chute, le premier. Plusieurs restent ouvrables.
            <Accordion
              multiple
              render={<ol />}
              className="border-t border-line"
              defaultValue={chute.modules.filter((m, n) => (chute.pire ? m.etapes.some((e) => e.index === chute.pire!.index) : n === 0)).map((m) => m.id)}
            >
              {chute.modules.map((m) => {
                const derniere = m.etapes.at(-1)!;
                const contientPire = chute.pire !== null && m.etapes.some((e) => e.index === chute.pire!.index);
                const plusLongue = Math.max(...m.etapes.map((e) => e.dureeSecondes ?? 0));
                return (
                  <AccordionItem key={m.id} value={m.id} render={<li />} className="last:border-b">
                    <AccordionHeader className="text-sm">
                      <AccordionTrigger className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[18px_minmax(0,1fr)_48px] items-center gap-x-3 gap-y-1.5 rounded-md px-2 py-3 text-left text-sm transition-colors hover:bg-hover sm:grid-cols-[18px_minmax(0,1fr)_minmax(120px,2fr)_48px]">
                        <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="grid min-w-0">
                          <span className="truncate font-medium">{m.titre}</span>
                          <span className="legende font-normal text-ink-3">
                            <span className="donnee text-xs">{m.etapes.length}</span> leçon{m.etapes.length > 1 ? "s" : ""}
                            {contientPire ? " · décrochage" : null}
                            <span className="sr-only">, dernière leçon terminée par {pourcentage(derniere.part)} des élèves</span>
                          </span>
                        </span>
                        {/* Barre de la dernière leçon du module ; le nom du bouton la dit déjà (sr-only ci-dessus). */}
                        <Meter
                          value={derniere.part}
                          taille="epaisse"
                          aria-label={`Dernière leçon de ${m.titre}`}
                          aria-hidden="true"
                          className={cn("col-span-2 col-start-2 row-start-2 sm:col-span-1 sm:col-start-3 sm:row-start-1", BARRE_NEUTRE)}
                        >
                          <MeterTrack>
                            <MeterIndicator />
                          </MeterTrack>
                        </Meter>
                        <span className="donnee col-start-3 row-start-1 text-right text-ink-2 sm:col-start-4" aria-hidden="true">
                          {pourcentage(derniere.part)}
                        </span>
                      </AccordionTrigger>
                    </AccordionHeader>
                    <AccordionPanel>
                      <ol className="grid gap-2.5 pt-1 pb-4 pl-[30px]">
                        {m.etapes.map((e) => {
                          const attention = chute.pire?.index === e.index;
                          const precedente = chute.etapes[e.index - 1];
                          return (
                            <Fragment key={e.id}>
                              <li className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(120px,2fr)_48px]">
                                <span className={cn("col-start-1 row-start-1 min-w-0 truncate", attention && "font-medium text-ink")}>{e.titre}</span>
                                <Meter
                                  value={e.part}
                                  taille="epaisse"
                                  ton={attention ? "attention" : "accent"}
                                  aria-label={attention ? `${e.titre}, la leçon où les élèves décrochent le plus` : e.titre}
                                  className={cn("col-span-2 col-start-1 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1", !attention && BARRE_NEUTRE)}
                                >
                                  <MeterTrack>
                                    <MeterIndicator />
                                  </MeterTrack>
                                </Meter>
                                <span className={cn("donnee col-start-2 row-start-1 text-right sm:col-start-3", attention ? "text-ink" : "text-ink-3")}>
                                  {pourcentage(e.part)}
                                </span>
                              </li>
                              {attention && precedente ? (
                                // L'explication suit la leçon qui décroche, là où l'œil est déjà : une phrase à plat, pas un
                                // encart dans la carte (2026-11-13) ; l'icône ambre porte l'état, la teinte reste sur la barre.
                                <li className="flex max-w-texte items-start gap-2 text-sm text-pretty text-ink-2">
                                  <TriangleAlert className="mt-0.5 size-4 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />
                                  <p>
                                    {guillemets(e.titre)} perd <span className="donnee">{chute.pire!.baisse}</span>
                                    {FINE}points{FINE}: <span className="donnee">{pourcentage(e.part)}</span> des élèves la terminent, contre{" "}
                                    <span className="donnee">{pourcentage(precedente.part)}</span> pour la leçon précédente.
                                    {e.dureeSecondes && e.dureeSecondes === plusLongue && m.etapes.length > 1 ? (
                                      <>
                                        {" "}
                                        C’est la plus longue du module, <span className="donnee">{formaterDuree(e.dureeSecondes)}</span>.
                                      </>
                                    ) : null}{" "}
                                    C’est là que les élèves décrochent le plus.
                                  </p>
                                </li>
                              ) : null}
                            </Fragment>
                          );
                        })}
                      </ol>
                    </AccordionPanel>
                  </AccordionItem>
                );
              })}
            </Accordion>
          ) : (
            <p className="text-sm text-ink-3">Aucune leçon publiée dans cette formation</p>
          )}
        </Card>
      ) : null}
    </>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des statistiques…
      </p>
      <Skeleton className="-mb-4 h-3.5 w-64 max-w-full" />
      <Card className={cn(GRILLE_INDICATEURS, "gap-px bg-line py-0 dark:border-line-strong")} aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-2 bg-surface p-4 @min-[600px]:p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-2 h-8 w-16" />
            <Skeleton className="h-3 w-10" />
            <Skeleton className="mt-2 h-3 w-36" />
          </div>
        ))}
      </Card>
      <Card className="gap-4 px-carte py-carte dark:border-line-strong" aria-busy="true">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-80" />
        <Skeleton className="h-[240px] w-full rounded-lg" />
      </Card>
    </>
  );
}
