import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { BoutonNouvelleAmelioration } from "@/components/admin/qualiopi/reclamations/formulaire-amelioration";
import {
  BADGE_STATUT_AMELIORATION,
  BADGE_STATUT_RECLAMATION,
  delaiTraitement,
  LIBELLES_STATUT_AMELIORATION,
  LIBELLES_STATUT_RECLAMATION,
  libelleOrigineAmelioration,
  libelleOrigineReclamation,
} from "@/components/admin/qualiopi/reclamations/libelles";
import { TraiterReclamation } from "@/components/admin/qualiopi/reclamations/traiter-reclamation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ilYa } from "@/lib/date-relative";
import { prisma } from "@/lib/db";
import { reclamationAdmin, reclamationsPourLien } from "@/lib/qualiopi/reclamations";
import { exigerAdmin } from "@/lib/session";
import { EMAIL } from "@/lib/typographie";

export async function generateMetadata({ params }: PageProps<"/admin/reclamations/[id]">): Promise<Metadata> {
  const { id } = await params;
  await exigerAdmin();
  const r = await prisma.reclamation.findUnique({ where: { id }, select: { objet: true } });
  if (!r) notFound();
  return { title: `${r.objet} · Réclamation` };
}

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });

// Une réclamation : ce qui a été signalé (qui, quand, session), le traitement (statut, réponse, envoi par e-mail), puis
// les actions d'amélioration qui en sont nées, avec « Créer une action d'amélioration » préremplie.
export default function PageReclamation({ params }: PageProps<"/admin/reclamations/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Reclamation params={params} />
      </Suspense>
    </main>
  );
}

async function Reclamation({ params }: Pick<PageProps<"/admin/reclamations/[id]">, "params">) {
  await exigerAdmin();
  const { id } = await params;
  const [r, pourLien] = await Promise.all([reclamationAdmin(id), reclamationsPourLien()]);
  if (!r) notFound();
  const adresse = r.email ?? r.user?.email ?? null;
  const reclamations = pourLien.map((x) => ({ id: x.id, libelle: `${x.objet} · ${x.nom}` }));
  if (!reclamations.some((x) => x.id === r.id)) reclamations.unshift({ id: r.id, libelle: `${r.objet} · ${r.nom}` });

  return (
    <>
      <Link
        href="/admin/reclamations"
        className="relative cible-tactile texte-meta -mb-2 inline-flex w-fit items-center gap-1.5 text-ink-3 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Réclamations
      </Link>
      <EntetePage
        titre={r.objet}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant={BADGE_STATUT_RECLAMATION[r.statut]}>{LIBELLES_STATUT_RECLAMATION[r.statut]}</Badge>
            Déposée {ilYa(r.createdAt)}
            {r.traiteeLe ? `, traitée ${delaiTraitement(r.createdAt, r.traiteeLe)}` : null}
          </span>
        }
      />

      <div className="grid items-start gap-5 @min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 gap-5">
          <section aria-labelledby="titre-signalement" className="grid gap-2.5">
            <h2 id="titre-signalement" className="titre-carte">
              Ce qui a été signalé
            </h2>
            <Card variant="cadre" className="gap-3 px-ligne py-4 dark:border-line-strong">
              <p className="text-[0.9375rem] whitespace-pre-line text-pretty text-ink">{r.message}</p>
            </Card>
          </section>

          <section aria-labelledby="titre-traitement" className="grid gap-2.5">
            <h2 id="titre-traitement" className="titre-carte">
              Traitement
            </h2>
            <Card variant="cadre" className="px-ligne py-4 dark:border-line-strong">
              <TraiterReclamation id={r.id} statut={r.statut} reponse={r.reponse} adresse={adresse} />
            </Card>
          </section>
        </div>

        <aside className="grid min-w-0 gap-5" aria-label="Détails">
          <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
            <dl className="grid divide-y divide-line">
              <Ligne libelle="Par">
                {r.user ? (
                  <Link href={`/admin/eleves/${r.user.id}`} className="lien relative cible-tactile">
                    {r.nom}
                  </Link>
                ) : (
                  r.nom
                )}
              </Ligne>
              <Ligne libelle="Origine">{libelleOrigineReclamation(r.origine)}</Ligne>
              <Ligne libelle={`Adresse ${EMAIL}`}>{adresse ? <span className="[overflow-wrap:anywhere]">{adresse}</span> : "Non connue"}</Ligne>
              <Ligne libelle="Session">{r.session ? `${r.session.nom} · ${r.session.formation.titre}` : "Aucune en particulier"}</Ligne>
              <Ligne libelle="Déposée le">{DATE.format(r.createdAt)}</Ligne>
              {r.traiteeLe ? <Ligne libelle="Traitée le">{DATE.format(r.traiteeLe)}</Ligne> : null}
            </dl>
          </Card>

          <section aria-labelledby="titre-actions" className="grid gap-2.5">
            <h2 id="titre-actions" className="titre-carte">
              Amélioration continue
            </h2>
            {r.ameliorations.length ? (
              <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
                <ul aria-label="Actions d’amélioration liées">
                  {r.ameliorations.map((a) => (
                    <li key={a.id} className="grid gap-1 border-t border-line px-ligne py-3 first:border-t-0">
                      <p className="text-sm text-pretty text-ink">{a.description}</p>
                      {/* L'origine n'est dite que si elle n'est pas cette réclamation ; une action faite dit sa date de réalisation */}
                      <p className="texte-meta flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-3">
                        <Badge variant={BADGE_STATUT_AMELIORATION[a.statut]}>{LIBELLES_STATUT_AMELIORATION[a.statut]}</Badge>
                        {[
                          a.origine === "reclamation" ? null : libelleOrigineAmelioration(a.origine),
                          a.statut === "FAITE" && a.realiseeLe
                            ? `faite le ${JOUR.format(a.realiseeLe)}`
                            : a.echeance
                              ? `prévue le ${JOUR.format(a.echeance)}`
                              : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            <BoutonNouvelleAmelioration reclamations={reclamations} variante="contour" depart={{ origine: "reclamation", reclamationId: r.id }}>
              Créer une action d’amélioration
            </BoutonNouvelleAmelioration>
            <Link href="/admin/amelioration" className="texte-meta lien relative cible-tactile w-fit text-ink-2">
              Voir tout le registre
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 px-ligne py-2.5">
      <dt className="texte-meta text-ink-3">{libelle}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la réclamation…
      </p>
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-5 w-56" />
      </div>
      <div className="grid gap-5 @min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]" aria-hidden="true">
        <Skeleton className="h-80 rounded-panneau" />
        <Skeleton className="h-64 rounded-panneau" />
      </div>
    </>
  );
}
