import { UserRoundCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { EntetePage } from "@/components/admin/entete-page";
import { Pagination } from "@/components/admin/pagination";
import { EtatVide } from "@/components/etat-vide";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { detailMois, moisCourant, suiviActifs } from "@/lib/inscrits-actifs";
import type { EtatInscrit, MotifActif } from "@/lib/inscrits-actifs-regle";
import { organismeCourant } from "@/lib/organisme/contexte";
import { estOffreHebergee, OFFRES_HEBERGEES, palierDe, PALIERS_ACTIFS } from "@/lib/organisme/offre-hebergee";
import { exigerAdmin } from "@/lib/session";
import { dateInsecable, FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inscrits actifs" };

const PAR_PAGE = 25;
const parametres = z.object({
  mois: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

// Les dates du comptage sont des jours de Paris rangés à minuit UTC
const MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" });
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
const nomMois = (mois: string) => MOIS.format(new Date(`${mois}-01T00:00:00Z`));
const enTete = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
const nomJour = (jour: string) => dateInsecable(JOUR.format(new Date(`${jour}T00:00:00Z`)).replace(/^1 /, "1er "));

const ETATS: { etat: EtatInscrit; libelle: string; dit: string }[] = [
  { etat: "ACTIF", libelle: "Actifs", dit: "Ont suivi leur formation dans le mois" },
  { etat: "INACTIF", libelle: "Inactifs", dit: "Ont commencé, rien dans le mois" },
  { etat: "JAMAIS_VENU", libelle: "Jamais venus", dit: "Formation ouverte, aucune activité" },
  { etat: "A_VENIR", libelle: "À venir", dit: "Formation pas encore commencée" },
  { etat: "ABANDON", libelle: "Abandons", dit: "Départ noté dans leur session" },
  { etat: "ANCIEN", libelle: "Anciens", dit: "Formation ou accès terminé" },
];
const MOTIFS: Record<MotifActif, string> = {
  LECON: "leçon ouverte",
  EMARGEMENT: "présence signée",
  LIVE: "live suivi",
  LIVRABLE: "livrable déposé",
  QUIZ: "quiz passé",
  JURY: "passage devant un jury",
};
const motifsDits = (motifs: MotifActif[]) => enTete(motifs.map((m) => MOTIFS[m]).join(", "));

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

// Large : la liste à gauche ; l'offre, les états et les mois à droite. Au téléphone, l'une après l'autre, la liste en dernier.
const COLONNES = "mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]";
const COTE = "grid grid-cols-1 content-start gap-6 xl:order-last";

export default function PageActifs({ searchParams }: PageProps<"/admin/actifs">) {
  return (
    <main className="mx-auto w-full max-w-page-tableau px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Actifs searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Inscrits actifs d'un mois (lib/inscrits-actifs.ts) : les six états d'un inscrit, un seul par personne, puis la liste des
// actifs avec ce qui les rend actifs, pour que l'organisme vérifie lui-même son compte. `?mois=2026-11` ouvre un mois
// terminé, figé. Sur la plateforme hébergée, l'offre et son palier en tête ; aucun montant ici.
async function Actifs({ searchParams }: { searchParams: PageProps<"/admin/actifs">["searchParams"] }) {
  await exigerAdmin();
  await connection();
  const p = parametres.parse(await searchParams);
  const courant = moisCourant();
  const mois = p.mois ?? courant;
  const [detail, suivi] = await Promise.all([detailMois(mois, p.page, PAR_PAGE), suiviActifs()]);
  if (!detail) notFound();
  const { comptes, actifs, supprimes, page, pages } = detail;
  const adresse = (n: number) => {
    const q = new URLSearchParams();
    if (mois !== courant) q.set("mois", mois);
    if (n > 1) q.set("page", String(n));
    return `/admin/actifs${q.size ? `?${q}` : ""}#titre-actifs`;
  };

  return (
    <>
      <EntetePage titre="Inscrits actifs" description={`${enTete(nomMois(mois))}, ${detail.fige ? "compte arrêté" : "mois en cours"}`} />

      <div className={COLONNES}>
        <div className={COTE}>
          {mois === courant ? <Offre base={suivi.base} moisDeBase={suivi.moisDeBase} enCours={suivi.actifs} /> : null}
          <section aria-label={`Inscrits en ${nomMois(mois)}`} className={CADRE}>
            <dl>
              {ETATS.map(({ etat, libelle, dit }) => (
                <div key={etat} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line px-4 py-3 last:border-b-0">
                  <dt className="grid gap-0.5">
                    <span className={cn("text-sm text-ink", etat === "ACTIF" && "font-semibold")}>{libelle}</span>
                    <span className="texte-meta text-ink-3">{dit}</span>
                  </dt>
                  <dd className={cn("donnee", etat === "ACTIF" ? "text-lg font-semibold text-ink" : "text-sm text-ink-2")}>{formaterNombre(comptes[etat])}</dd>
                </div>
              ))}
            </dl>
          </section>
          {suivi.figes.length ? (
            <nav aria-labelledby="titre-mois" className="grid gap-2.5">
              <h2 id="titre-mois" className="titre-carte text-ink">
                Mois par mois
              </h2>
              <ul className={CADRE}>
                {[...(mois === courant ? [] : [{ mois: courant, actifs: suivi.actifs }]), ...suivi.figes].map((m) => (
                  <li key={m.mois} className="border-b border-line last:border-b-0">
                    <Link
                      href={m.mois === courant ? "/admin/actifs" : `/admin/actifs?mois=${m.mois}`}
                      aria-current={m.mois === mois ? "page" : undefined}
                      className="flex min-h-11 items-center justify-between gap-4 px-4 py-2.5 text-sm text-ink hover:bg-hover aria-[current=page]:bg-choisi aria-[current=page]:font-semibold"
                    >
                      <span>{m.mois === courant ? "Mois en cours" : enTete(nomMois(m.mois))}</span>
                      <span className="texte-meta font-normal text-ink-3">
                        <span className="donnee text-ink-2">{formaterNombre(m.actifs)}</span> actif{m.actifs > 1 ? "s" : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
        <section aria-labelledby="titre-actifs" className="grid grid-cols-1 gap-2.5">
          <h2 id="titre-actifs" className="titre-carte scroll-mt-24 text-ink">
            Qui est actif, et pourquoi
          </h2>
          <div className={CADRE}>
            {actifs.length ? (
              <ul aria-labelledby="titre-actifs">
                {actifs.map((a) => (
                  <li
                    key={a.id}
                    className="relative grid gap-x-4 gap-y-0.5 border-b border-line px-4 py-3 last:border-b-0 hover:bg-hover sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <Link
                        href={`/admin/eleves/${a.id}`}
                        className="truncate text-sm font-semibold text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                      >
                        {a.nom}
                      </Link>
                      <span className="texte-meta truncate text-ink-3">{a.email}</span>
                    </div>
                    <p className="texte-meta text-pretty text-ink-2">
                      {motifsDits(a.motifs)}
                      <span className="text-ink-3">
                        , <span className="whitespace-nowrap">dès le {nomJour(a.premierLe)}</span>
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EtatVide Icone={UserRoundCheck} titre="Aucun inscrit actif">
                Personne n’a suivi sa formation dans le mois
              </EtatVide>
            )}
          </div>
          {supprimes ? (
            <p className="texte-meta text-ink-3">
              {supprimes > 1 ? `${formaterNombre(supprimes)} comptes supprimés depuis comptent aussi.` : "Un compte supprimé depuis compte aussi."}
            </p>
          ) : null}
          <Pagination
            total={comptes.ACTIF - supprimes}
            debut={(page - 1) * PAR_PAGE + 1}
            affiches={actifs.length}
            page={page}
            pages={pages}
            precedente={page > 1 ? adresse(page - 1) : null}
            suivante={page < pages ? adresse(page + 1) : null}
            lienPage={adresse}
          />
        </section>
      </div>
    </>
  );
}

const plage = (palier: number) => {
  const dessous = PALIERS_ACTIFS.findLast((p) => p < palier);
  return dessous ? `${formaterNombre(dessous + 1)} à ${formaterNombre(palier)} actifs` : `jusqu’à ${formaterNombre(palier)} actifs`;
};

// Offre hébergée : son nom, son palier et la moyenne dont il vient, sous le mois en cours seulement. Un mois en cours plus haut que le palier est dit sans
// alarme : le palier suit la moyenne des mois terminés, et aucun accès ne se ferme. Rien sur une installation à un seul organisme.
function Offre({ base, moisDeBase, enCours }: { base: number | null; moisDeBase: number; enCours: number }) {
  const { unique, plan } = organismeCourant();
  if (unique || !estOffreHebergee(plan)) return null;
  const palier = base === null ? null : palierDe(base);
  return (
    <section aria-label="Votre offre" className={cn(CADRE, "grid gap-1 px-4 py-3.5")}>
      <p className="text-sm font-semibold text-ink">
        Offre {OFFRES_HEBERGEES[plan]}
        {base === null ? null : palier ? `, ${plage(palier)}` : ", sur devis"}
      </p>
      <p className="texte-meta text-pretty text-ink-3">
        {base === null
          ? "Palier fixé à la fin du premier mois"
          : moisDeBase === 1
            ? `Compte du mois terminé${FINE}: ${formaterNombre(base)}`
            : `Moyenne des ${moisDeBase} derniers mois terminés${FINE}: ${formaterNombre(base)}`}
      </p>
      {palier && enCours > palier ? <p className="texte-meta text-pretty text-ink-3">Mois en cours au-dessus{FINE}: rien ne se bloque</p> : null}
    </section>
  );
}

function Squelette() {
  return (
    <>
      <div className="grid gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des inscrits actifs…
        </p>
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-56 max-w-full" />
      </div>
      <div className={COLONNES} aria-hidden="true">
        <div className={cn(CADRE, "xl:order-last")}>
          {ETATS.map(({ etat }) => (
            <div key={etat} className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-b-0">
              <div className="grid gap-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-44" />
              </div>
              <Skeleton className="h-4 w-8" />
            </div>
          ))}
        </div>
        <div className="grid gap-2.5 max-xl:hidden">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    </>
  );
}
