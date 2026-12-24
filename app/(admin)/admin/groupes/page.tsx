import { Archive, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { EntetePage } from "@/components/admin/entete-page";
import { ControleSegmente } from "@/components/controle-segmente";
import { ActionsTag, BoutonFormationsTag, BoutonNouveauGroupe, FournisseurTags, LigneTag } from "@/components/admin/tags";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Tag } from "@/components/tag";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/lib/env";
import { CLE_TAG_LAB } from "@/lib/lab";
import { exigerAdmin } from "@/lib/session";
import { formationsRattachables, listeTagsAdmin, type TagAdmin } from "@/lib/tags";
import { dateInsecable, FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves } from "@/lib/validations/eleves";
import { prochaineCouleur } from "@/lib/validations/tags";
import { marque } from "@/lib/marque";

export const metadata: Metadata = { title: "Groupes d’accès" };

type ParamsTags = PageProps<"/admin/groupes">["searchParams"];

// `?tag=<clé>` ouvre la fenêtre de ce groupe d'accès (une clé inconnue est ignorée) ; `?vue=archives` montre les groupes
// archivés. Le paramètre garde le nom du modèle (`Tag`, nom historique).
const ouvertureSchema = z.object({
  tag: z.string().trim().min(1).max(60).optional().catch(undefined),
  vue: z.enum(["actifs", "archives"]).catch("actifs"),
});
const JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });

export default function PageTags({ searchParams }: PageProps<"/admin/groupes">) {
  return (
    <main className="mx-auto w-full max-w-page-tableau px-4 py-contenu sm:px-5">
      {/* Colonne étroite ancrée à gauche du cadre des listes (Élèves, Offres) : le titre ne saute plus de 152 px d'une
          entrée de la barre à l'autre (repasse du 2026-12-05). */}
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Suspense fallback={<SqueletteTags />}>
          <ListeTags searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

const premier = (valeur: string | string[] | undefined) => (Array.isArray(valeur) ? valeur[0] : valeur);

// Page des groupes d'accès (modèle `Tag`, nom historique ; maquette v5, s12) : onglets « Actifs » et « Archivés » avec
// leurs compteurs (seulement s'il y a des archivés), puis une liste étroite (page formulaire), une ligne par groupe au même
// gabarit, deux rangées au plus (2026-11-13) : son nom (qui mène à sa page) et ses élèves actifs, puis ce qu'il ouvre
// et, seulement quand c'est vrai, ce qui le vend ; le menu « … » en bout de ligne, dernier au clavier. La clé de
// l'automatisation vit sur la page du groupe ; « Nouveau groupe » en tête de page, comme Élèves, Formations et Lives.
async function ListeTags({ searchParams }: { searchParams: ParamsTags }) {
  await exigerAdmin();
  const brut = await searchParams;
  const ouverture = ouvertureSchema.parse({ tag: premier(brut.tag), vue: premier(brut.vue) });
  const [tous, formations] = await Promise.all([listeTagsAdmin(), formationsRattachables()]);
  const autres = tous.map((t) => ({ id: t.id, nom: t.nom, couleur: t.couleur }));
  const archives = tous.filter((t) => t.archiveLe);
  // Un tag ouvert par l'adresse s'affiche dans son onglet.
  const vue = ouverture.tag ? (archives.some((t) => t.cle === ouverture.tag) ? "archives" : "actifs") : ouverture.vue;
  const tags = vue === "archives" ? archives : tous.filter((t) => !t.archiveLe);

  return (
    <FournisseurTags produitLab={env.STRIPE_LAB_PRODUCT_ID ?? null}>
      <EntetePage
        dansOnglet
        titre="Groupes d’accès"
        total={tous.length}
        className="max-w-page-formulaire"
        description="Ce qui ouvre formations et lives aux élèves"
        action={
          vue === "actifs" ? <BoutonNouveauGroupe couleur={prochaineCouleur(tous.map((t) => t.couleur))} formations={formations} autres={autres} /> : undefined
        }
        filtres={
          archives.length || vue === "archives" ? (
            <ControleSegmente
              etiquette="Groupes à afficher"
              actif={vue}
              elements={[
                { valeur: "actifs", libelle: "Actifs", compteur: formaterNombre(tous.length - archives.length), href: "/admin/groupes" },
                { valeur: "archives", libelle: "Archivés", compteur: formaterNombre(archives.length), href: "/admin/groupes?vue=archives" },
              ]}
            />
          ) : undefined
        }
      />

      <section
        aria-label={vue === "archives" ? "Groupes d’accès archivés" : "Groupes d’accès"}
        className={cn(cardVariants({ variant: "cadre" }), "@container max-w-page-formulaire dark:border-line-strong")}
      >
        {tags.length ? (
          <ul className="grid">
            {tags.map((t) => {
              const modifiable = { id: t.id, cle: t.cle, nom: t.nom, couleur: t.couleur, formations: t.formations.map((f) => f.id), offres: t.offres };
              return (
                <LigneTag
                  key={t.id}
                  cle={t.cle}
                  className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 transition-colors duration-150 ease-fil last:border-b-0 hover:bg-hover has-[a:focus-visible]:bg-hover @min-[560px]:grid-cols-[minmax(0,1fr)_auto_auto]"
                >
                  <div className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={`/admin/groupes/${t.id}`}
                      aria-label={`Page du groupe ${t.nom}`}
                      className="max-w-full rounded-full after:absolute after:inset-0"
                    >
                      <Tag nom={t.nom} couleur={t.couleur} className="nom max-w-full" />
                    </Link>
                    {t.archiveLe ? <Etat ton="neutre">{`Archivé le ${dateInsecable(JOUR.format(t.archiveLe))}`}</Etat> : null}
                  </div>
                  {/* Les élèves actifs (même compte que la page du groupe : élèves seulement, ni administrateur ni aperçu) */}
                  <p className="texte-meta col-span-2 row-start-3 whitespace-nowrap text-ink-3 @min-[560px]:col-span-1 @min-[560px]:col-start-2 @min-[560px]:row-start-1 @min-[560px]:justify-self-end">
                    <Link href={adresseEleves({ tag: t.cle, filtre: "actifs" })} className="cible-tactile relative underline-offset-3 hover:underline">
                      <span className="donnee text-ink-2">{formaterNombre(t.elevesActifs)}</span> élève{t.elevesActifs > 1 ? "s" : ""}
                    </Link>
                  </p>
                  <div className="texte-meta col-span-2 row-start-2 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-ink-3">
                    <Ouvre
                      tag={t}
                      bouton={t.formations.length || t.evenements ? null : <BoutonFormationsTag tag={modifiable} formations={formations} autres={autres} />}
                    />
                    <Offres tag={t} />
                  </div>
                  <div className="col-start-2 row-start-1 self-start @min-[560px]:col-start-3 @min-[560px]:row-span-2">
                    <ActionsTag
                      tag={modifiable}
                      formations={formations}
                      autres={autres}
                      supprimable={t.cle !== CLE_TAG_LAB && !t.offres.length && t.accesDonnes === 0 && t.evenements === 0 && !t.liens}
                      archive={Boolean(t.archiveLe)}
                      ouvrir={ouverture.tag === t.cle}
                    />
                  </div>
                </LigneTag>
              );
            })}
          </ul>
        ) : vue === "archives" ? (
          <EtatVide Icone={Archive} titre="Aucun groupe archivé">
            Ceux qui l’ont gardent leur accès
          </EtatVide>
        ) : (
          <EtatVide Icone={KeyRound} titre="Aucun groupe d’accès pour l’instant">
            Un par formation, lot ou promotion
          </EtatVide>
        )}
      </section>
    </FournisseurTags>
  );
}

// Offres qui donnent le groupe (la vente vit sur elles) : leur nombre, le nom de la seule, ou l'abonnement du Lab (un
// fait, pas un état : sans point). Rien quand aucune offre ne le vend (le cas courant, dit une fois par ligne de trop).
function Offres({ tag }: { tag: TagAdmin }) {
  if (tag.cle === CLE_TAG_LAB) return <span>{marque.lab ? "Vendu par l’abonnement Stripe du Lab" : "Vendu par son abonnement Stripe d’origine"}</span>;
  if (!tag.offres.length) return null;
  const [seule] = tag.offres;
  return (
    <Link
      href={tag.offres.length > 1 ? "/admin/offres" : `/admin/offres/${seule.id}`}
      className="relative min-w-0 truncate text-ink-2 underline-offset-3 hover:underline pointer-coarse:-mt-1 pointer-coarse:-mb-5.5 pointer-coarse:pt-1 pointer-coarse:pb-5.5"
    >
      {tag.offres.length > 1 ? (
        <>
          Vendu par <span className="donnee">{formaterNombre(tag.offres.length)}</span> offres
        </>
      ) : (
        `Vendu par ${seule.nom}`
      )}
    </Link>
  );
}

// Formations ouvertes par un groupe, sur une seule ligne : les deux premières, puis « +N » (les autres nommées au survol
// et aux lecteurs d'écran) ; un brouillon le dit après un point médian. Sans formation, le public d'événements qu'il
// définit (le Lab) ou l'accès aux lives qu'il donne (« Lives »), puis de quoi en choisir.
const OUVRE_VISIBLES = 2;

function Ouvre({ tag, bouton }: { tag: TagAdmin; bouton: React.ReactNode }) {
  if (!tag.formations.length) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2">
        <span>
          {/* Un groupe qui donne l'accès aux lives n'est pas vide : le dire avant de proposer des formations */}
          {tag.lives ? "Accès aux lives" : "Aucune formation"}
          {tag.evenements ? ` · public de ${tag.evenements} live${tag.evenements > 1 ? "s" : ""}` : ""}
        </span>
        {bouton}
      </span>
    );
  }
  const visibles = tag.formations.length > OUVRE_VISIBLES + 1 ? tag.formations.slice(0, OUVRE_VISIBLES) : tag.formations;
  const autres = tag.formations.slice(visibles.length);
  return (
    <p className="flex min-w-0 max-w-full items-baseline gap-1">
      <span className="min-w-0 truncate pointer-coarse:-my-3.5 pointer-coarse:py-3.5">
        Ouvre{FINE}:{" "}
        {visibles.map((f, i) => (
          <span key={f.id}>
            {i ? ", " : ""}
            <Link href={`/admin/formations/${f.id}`} className="relative cible-tactile text-ink-2 underline-offset-3 hover:underline">
              {f.titre}
            </Link>
            {f.statut === "BROUILLON" ? " · brouillon" : ""}
          </span>
        ))}
      </span>
      {autres.length ? (
        <span className="donnee shrink-0 text-xs text-ink-2" title={autres.map((f) => f.titre).join(", ")}>
          <span aria-hidden="true">+{autres.length}</span>
          <span className="sr-only">
            {" "}
            et {autres.length} autre{autres.length > 1 ? "s" : ""}
            {FINE}: {autres.map((f) => f.titre).join(", ")}
          </span>
        </span>
      ) : null}
    </p>
  );
}

function SqueletteTags() {
  return (
    <>
      <div className="grid max-w-page-formulaire gap-2" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des groupes d’accès…
        </p>
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-40 @max-[560px]:size-9" />
        </div>
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className={cn(cardVariants({ variant: "cadre" }), "max-w-page-formulaire dark:border-line-strong")} aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-6 w-32 rounded-full" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        ))}
      </div>
    </>
  );
}
