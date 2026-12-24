import { ArrowLeft, Sprout } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { FiltreOrigine } from "@/components/admin/qualiopi/reclamations/filtre-origine";
import { type ActionEdition, BoutonNouvelleAmelioration, MenuAmelioration } from "@/components/admin/qualiopi/reclamations/formulaire-amelioration";
import { BADGE_STATUT_AMELIORATION, LIBELLES_STATUT_AMELIORATION, libelleOrigineAmelioration } from "@/components/admin/qualiopi/reclamations/libelles";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { partiesParis } from "@/lib/heure-paris";
import { ameliorationsAdmin, lireFiltresAmelioration, reclamationsPourLien } from "@/lib/qualiopi/reclamations";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre, INSECABLE } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";
import { STATUTS_AMELIORATION } from "@/lib/validations/qualiopi";

export const metadata: Metadata = { title: "Amélioration continue" };

const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });
const cle = (s: (typeof STATUTS_AMELIORATION)[number]) => s.toLowerCase().replace("_", "-");

// Registre d'amélioration continue (indicateur 32) : chaque action, son origine (réclamation, questionnaires, audit,
// veille, équipe), son statut, son échéance (en retard signalée) ou sa date de réalisation, et la réclamation dont elle
// vient. Filtres par statut et par origine dans l'adresse ; ce qu'un filtre fixe ne se répète pas sur les lignes.
export default function PageAmelioration({ searchParams }: PageProps<"/admin/amelioration">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Registre searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Registre({ searchParams }: Pick<PageProps<"/admin/amelioration">, "searchParams">) {
  await exigerAdmin();
  const recherche = await searchParams;
  const filtres = lireFiltresAmelioration(premier(recherche.statut), premier(recherche.origine));
  const [{ actions, compteurs }, pourLien] = await Promise.all([ameliorationsAdmin(filtres), reclamationsPourLien()]);
  const reclamations = pourLien.map((r) => ({ id: r.id, libelle: `${r.objet} · ${r.nom}` }));
  const aujourdhui = partiesParis(new Date()).jour;
  const adresse = (statut: string | null) => {
    const p = new URLSearchParams();
    if (statut) p.set("statut", statut);
    if (filtres.origine) p.set("origine", filtres.origine);
    const q = p.toString();
    return q ? `/admin/amelioration?${q}` : "/admin/amelioration";
  };
  const total = compteurs.A_FAIRE + compteurs.EN_COURS + compteurs.FAITE;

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
        titre="Amélioration continue"
        description="Indicateur 32 · les actions et leur suivi"
        action={<BoutonNouvelleAmelioration reclamations={reclamations}>Nouvelle action</BoutonNouvelleAmelioration>}
        filtres={
          <>
            <ControleSegmente
              etiquette="Filtrer par statut"
              actif={filtres.statut ? cle(filtres.statut) : "toutes"}
              elements={[
                { valeur: "toutes", libelle: "Toutes", compteur: formaterNombre(total), href: adresse(null) },
                ...STATUTS_AMELIORATION.map((s) => ({
                  valeur: cle(s),
                  libelle: LIBELLES_STATUT_AMELIORATION[s],
                  compteur: formaterNombre(compteurs[s]),
                  href: adresse(cle(s)),
                })),
              ]}
            />
            <FiltreOrigine origine={filtres.origine} statut={filtres.statut ? cle(filtres.statut) : null} />
          </>
        }
      />

      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
        {actions.length ? (
          <ul aria-label="Actions d’amélioration">
            {actions.map((a) => {
              const jour = a.echeance ? partiesParis(a.echeance).jour : "";
              const enRetard = Boolean(a.echeance) && a.statut !== "FAITE" && jour < aujourdhui;
              const resume = a.description.length > 60 ? `${a.description.slice(0, 60)}…` : a.description;
              return (
                <li
                  key={a.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-t border-line px-ligne py-3.5 first:border-t-0"
                >
                  <div className="grid min-w-0 gap-1">
                    <p className="text-sm text-pretty whitespace-pre-line text-ink">{a.description}</p>
                    {/* Une ligne de méta, morceaux séparés par « · » : le statut seulement sous « Toutes » (sinon le filtre le
                        dit), l'origine seulement sans filtre d'origine, la date utile (réalisation d'une action faite, sinon
                        échéance, en retard signalé), puis la réclamation d'où elle vient */}
                    <p className="texte-meta text-ink-3">
                      {filtres.statut ? null : (
                        <Badge variant={BADGE_STATUT_AMELIORATION[a.statut]} className="mr-1.5 align-middle">
                          {LIBELLES_STATUT_AMELIORATION[a.statut]}
                        </Badge>
                      )}
                      {/* Le séparateur colle au morceau qu'il annonce (espace insécable) : jamais seul en fin de ligne */}
                      {[
                        filtres.origine ? null : <span key="origine">{libelleOrigineAmelioration(a.origine)}</span>,
                        a.statut === "FAITE" && a.realiseeLe ? (
                          <span key="date">faite le {JOUR.format(a.realiseeLe)}</span>
                        ) : a.echeance ? (
                          <span key="date" className={enRetard ? "font-medium text-warn-text" : undefined}>
                            {enRetard ? "en retard, prévue" : "prévue"} le {JOUR.format(a.echeance)}
                          </span>
                        ) : null,
                        a.reclamation ? (
                          <Link key="reclamation" href={`/admin/reclamations/${a.reclamation.id}`} className="lien relative cible-tactile text-ink-2">
                            {a.reclamation.objet}
                          </Link>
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
                  <MenuAmelioration
                    action={{
                      id: a.id,
                      origine: a.origine as ActionEdition["origine"],
                      description: a.description,
                      statut: a.statut,
                      echeance: jour,
                      reclamationId: a.reclamationId,
                    }}
                    resume={resume}
                    reclamations={
                      a.reclamation && !reclamations.some((r) => r.id === a.reclamation?.id)
                        ? [{ id: a.reclamation.id, libelle: a.reclamation.objet }, ...reclamations]
                        : reclamations
                    }
                  />
                </li>
              );
            })}
          </ul>
        ) : total || filtres.origine ? (
          <EtatVide Icone={Sprout} titre="Aucune action pour ce filtre">
            Changez de statut ou d’origine
          </EtatVide>
        ) : (
          <EtatVide Icone={Sprout} titre="Registre vide">
            Notez ce que vous améliorez et pourquoi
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
        Chargement du registre…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-10 w-40 rounded-md" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-80 max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-2 border-t border-line px-ligne py-4 first:border-t-0">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-48" />
          </div>
        ))}
      </Card>
    </>
  );
}
