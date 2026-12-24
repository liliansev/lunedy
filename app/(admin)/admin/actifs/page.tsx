import { Search, UserRoundCheck, X } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { Input } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import { MoisActifs } from "@/components/admin/mois-actifs";
import { Pagination } from "@/components/admin/pagination";
import { EtatVide } from "@/components/etat-vide";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type DetailMois, detailMois, moisCourant, suiviActifs } from "@/lib/inscrits-actifs";
import { type EtatInscrit, ETATS_INSCRIT, type MotifActif } from "@/lib/inscrits-actifs-regle";
import { organismeCourant } from "@/lib/organisme/contexte";
import { estOffreHebergee, OFFRES_HEBERGEES, palierDe, PALIERS_ACTIFS } from "@/lib/organisme/offre-hebergee";
import { exigerAdmin } from "@/lib/session";
import { dateInsecable, FINE, formaterNombre, nomCite } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inscrits actifs" };

// Une page tient à peu près dans un écran de téléphone, avec les comptes au-dessus
const PAR_PAGE = 8;
const parametres = z.object({
  mois: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  etat: z.enum(ETATS_INSCRIT).catch("ACTIF"),
  q: z.string().trim().max(100).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

// Les dates du comptage sont des jours de Paris rangés à minuit UTC
const MOIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" });
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
const MOIS_COURT = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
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
const TUILES = "grid grid-cols-3 gap-1 p-1.5 sm:grid-cols-6";
const TUILE = "grid min-h-14 content-center justify-items-center gap-0.5 rounded-lg px-1 py-1.5 text-center";

export default function PageActifs({ searchParams }: PageProps<"/admin/actifs">) {
  return (
    <main className="mx-auto w-full max-w-page-tableau px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Actifs searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Inscrits actifs d'un mois (lib/inscrits-actifs.ts), en une page courte : l'offre et les six états d'un inscrit, un seul par
// personne, puis la liste de l'état choisi (`?etat=`), les actifs d'abord avec ce qui les rend actifs, pour que
// l'organisme vérifie lui-même son compte. `?mois=2026-11` ouvre un mois terminé, figé. Aucun montant ici.
async function Actifs({ searchParams }: { searchParams: PageProps<"/admin/actifs">["searchParams"] }) {
  await exigerAdmin();
  await connection();
  const p = parametres.parse(await searchParams);
  const courant = moisCourant();
  const mois = p.mois ?? courant;
  const [detail, suivi] = await Promise.all([detailMois(mois, { etat: p.etat, q: p.q, page: p.page, parPage: PAR_PAGE }), suiviActifs()]);
  if (!detail) notFound();
  const { etat, page, pages, total } = detail;
  const adresse = (v: { mois?: string; etat?: EtatInscrit; q?: string; page?: number }) => {
    const q = new URLSearchParams();
    if (v.mois && v.mois !== courant) q.set("mois", v.mois);
    if (v.etat && v.etat !== "ACTIF") q.set("etat", v.etat);
    if (v.q) q.set("q", v.q);
    if (v.page && v.page > 1) q.set("page", String(v.page));
    return `/admin/actifs${q.size ? `?${q}` : ""}`;
  };
  const lienPage = (n: number) => `${adresse({ mois, etat, q: p.q, page: n })}#titre-liste`;
  const choisi = ETATS.find((e) => e.etat === etat) ?? ETATS[0];
  const listeMois = [{ mois: courant, actifs: suivi.actifs }, ...suivi.figes].map((m) => ({
    href: adresse({ mois: m.mois }),
    nom: enTete(nomMois(m.mois)),
    court: enTete(MOIS_COURT.format(new Date(`${m.mois}-01T00:00:00Z`))),
    compte: `${formaterNombre(m.actifs)} actif${m.actifs > 1 ? "s" : ""}`,
    choisi: m.mois === mois,
  }));

  return (
    <>
      <EntetePage dansOnglet titre="Inscrits actifs" action={<MoisActifs mois={listeMois} />} />

      <section aria-label={`Inscrits en ${nomMois(mois)}`} className={cn(CADRE, "mt-4")}>
        {detail.fige ? (
          <p className="texte-meta border-b border-line px-4 py-2.5 text-ink-3">Mois terminé{FINE}: seule la liste des actifs est gardée</p>
        ) : (
          <Offre base={suivi.base} moisDeBase={suivi.moisDeBase} enCours={detail.comptes.ACTIF} />
        )}
        <ul className={TUILES}>
          {ETATS.map(({ etat: e, libelle }) => {
            const n = detail.comptes[e];
            const contenu = (
              <>
                <span className={cn("donnee text-lg leading-6 font-semibold", n ? "text-ink" : "text-ink-3")}>{formaterNombre(n)}</span>
                <span className="texte-meta text-ink-2">{libelle}</span>
              </>
            );
            // Un mois figé ne garde que la liste de ses actifs ; un état vide n'a rien à ouvrir
            return (
              <li key={e}>
                {e === etat || (n > 0 && !detail.fige) ? (
                  <Link
                    href={adresse({ mois, etat: e, q: p.q })}
                    scroll={false}
                    aria-current={e === etat ? "true" : undefined}
                    className={cn(TUILE, "hover:bg-hover aria-[current=true]:bg-choisi")}
                  >
                    {contenu}
                  </Link>
                ) : (
                  <div className={TUILE}>{contenu}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="titre-liste" className="mt-5 grid grid-cols-1 gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h2 id="titre-liste" className="titre-carte scroll-mt-24 text-ink">
              {choisi.libelle}
            </h2>
            <p className="texte-meta text-ink-3">{choisi.dit}</p>
          </div>
          {p.q || total > PAR_PAGE ? <Recherche q={p.q} mois={mois === courant ? "" : mois} etat={etat} effacer={adresse({ mois, etat })} /> : null}
        </div>
        <Liste detail={detail} q={p.q} libelle={choisi.libelle} />
        <Pagination
          total={total}
          debut={(page - 1) * PAR_PAGE + 1}
          affiches={detail.inscrits.length}
          page={page}
          pages={pages}
          precedente={page > 1 ? lienPage(page - 1) : null}
          suivante={page < pages ? lienPage(page + 1) : null}
          lienPage={lienPage}
        />
      </section>
    </>
  );
}

function Liste({ detail: { inscrits, etat, fige, supprimes }, q, libelle }: { detail: DetailMois; q: string; libelle: string }) {
  return (
    <>
      <div className={CADRE}>
        {inscrits.length ? (
          <ul aria-labelledby="titre-liste">
            {inscrits.map((i) => (
              <li
                key={i.id}
                className="relative grid gap-x-4 border-b border-line px-4 py-2 last:border-b-0 hover:bg-hover sm:min-h-11 sm:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] sm:items-center"
              >
                <Link
                  href={`/admin/eleves/${i.id}`}
                  className="truncate text-sm font-semibold text-ink outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                >
                  {i.nom}
                </Link>
                <span className={cn("texte-meta truncate text-ink-3", i.motifs.length && "max-sm:hidden")}>{i.email}</span>
                {i.motifs.length ? (
                  <p className="texte-meta text-pretty text-ink-2">
                    {motifsDits(i.motifs)}
                    {i.premierLe ? <span className="whitespace-nowrap text-ink-3 max-sm:hidden">, dès le {nomJour(i.premierLe)}</span> : null}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={UserRoundCheck} titre={q ? `Aucun résultat dans ${nomCite(libelle)}` : "Aucun inscrit actif"}>
            {q ? (fige ? "Vérifiez le nom ou l’e-mail" : "Essayez un autre état") : "Personne n’a suivi sa formation dans le mois"}
          </EtatVide>
        )}
      </div>
      {supprimes && etat === "ACTIF" && !q ? (
        <p className="texte-meta text-ink-3">
          {supprimes > 1 ? `${formaterNombre(supprimes)} comptes supprimés depuis comptent aussi.` : "Un compte supprimé depuis compte aussi."}
        </p>
      ) : null}
    </>
  );
}

function Recherche({ q, mois, etat, effacer }: { q: string; mois: string; etat: EtatInscrit; effacer: string }) {
  return (
    <Form action="/admin/actifs" role="search" scroll={false} className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      {/* La clé remet le champ à la recherche de l'adresse quand un lien la change */}
      <Input
        key={`${etat}-${mois}-${q}`}
        name="q"
        type="search"
        defaultValue={q}
        aria-label="Rechercher un inscrit"
        placeholder="Nom ou e-mail"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-11 pr-10 pl-[38px] sm:pointer-fine:h-8 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {mois ? <input type="hidden" name="mois" value={mois} /> : null}
      {etat !== "ACTIF" ? <input type="hidden" name="etat" value={etat} /> : null}
      {q ? (
        <Link
          href={effacer}
          scroll={false}
          aria-label="Effacer la recherche"
          className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 after:absolute after:-inset-2 hover:bg-hover hover:text-ink sm:pointer-fine:right-0.5"
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </Form>
  );
}

const plage = (palier: number) => {
  const dessous = PALIERS_ACTIFS.findLast((p) => p < palier);
  return dessous ? `${formaterNombre(dessous + 1)} à ${formaterNombre(palier)} actifs` : `jusqu’à ${formaterNombre(palier)} actifs`;
};

// Offre hébergée : son nom, son palier et la moyenne dont il vient, sous le mois en cours seulement. Un mois en cours plus
// haut que le palier est dit sans alarme : le palier suit la moyenne des mois terminés, et aucun accès ne se ferme. Rien
// sur une installation à un seul organisme.
function Offre({ base, moisDeBase, enCours }: { base: number | null; moisDeBase: number; enCours: number }) {
  const { unique, plan } = organismeCourant();
  if (unique || !estOffreHebergee(plan)) return null;
  const palier = base === null ? null : palierDe(base);
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line px-4 py-2.5">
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
        {palier && enCours > palier ? ". Au-dessus ce mois-ci, rien ne se bloque" : null}
      </p>
    </div>
  );
}

function Squelette() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des inscrits actifs…
      </p>
      <div className="flex min-h-11 items-center justify-between gap-4" aria-hidden="true">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className={cn(CADRE, "mt-4")} aria-hidden="true">
        <div className={TUILES}>
          {ETATS.map(({ etat }) => (
            <div key={etat} className={TUILE}>
              <Skeleton className="h-5 w-8" />
              <Skeleton className="h-3 w-14" />
            </div>
          ))}
        </div>
      </div>
      <Skeleton className="mt-5 h-96 w-full" aria-hidden="true" />
    </div>
  );
}
