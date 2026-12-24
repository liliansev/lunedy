import { format, isThisYear } from "date-fns";
import { fr } from "date-fns/locale";
import { ArrowDown, ArrowUp, ChevronsUpDown, Users, Workflow } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { userAgent } from "next/server";
import { Suspense } from "react";
import { type AccesLigne, ActionsEleve, BoutonGererAccesCarte } from "@/components/admin/actions-eleve";
import { BoutonCopier } from "@/components/admin/copier";
import { dateColonne } from "@/components/admin/date-colonne";
import { BoutonInviterMembre, type TagAcces } from "@/components/admin/donner-acces";
import { EntetePage } from "@/components/admin/entete-page";
import { BarreEleves } from "@/components/admin/eleves/barre-eleves";
import { CarteEleve, FournisseurListeEleves, LigneEleve, ZoneResultats } from "@/components/admin/eleves/nouveaux";
import { RelanceInvitations } from "@/components/admin/eleves/relancer";
import { MenuTagsEnMasse } from "@/components/admin/eleves/tags-en-masse";
import { avecTri, type ColonneTriable, sensDe, type TriEleves, triElevesSchema, triSuivant } from "@/components/admin/eleves/tri";
import { FiltreEtiquette } from "@/components/admin/filtre-etiquette";
import { FiltreTag } from "@/components/admin/filtre-tag";
import { FournisseurEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { Pagination } from "@/components/admin/pagination";
import { RechercheEleves } from "@/components/admin/recherche-eleves";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { GroupeTags, TagReste } from "@/components/tag";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cardVariants } from "@/components/ui/card";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  type AccesListe,
  compteursEleves,
  ELEVES_PAR_PAGE,
  ELEVES_PAR_PAGE_TELEPHONE,
  type EtatAcces,
  etatAcces,
  ilYaCourt,
  LIBELLE_ORIGINE,
  listeEleves,
  nombreEleves,
  planRelances,
  type ProgressionFormation,
  relancesParJour,
  tagsAcces,
} from "@/lib/eleves";
import { libelleAutomatisationParId } from "@/lib/automatisations-admin";
import { prisma } from "@/lib/db";
import { etiquettesChoix } from "@/lib/etiquettes";
import { deNom, initiales, teinteAvatar } from "@/lib/initiales";
import { exigerAdmin } from "@/lib/session";
import { marquerArchives } from "@/lib/tags";
import { dateInsecable, FINE, formaterNombre, guillemets, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { LIBELLE_DECLENCHEUR } from "@/lib/validations/automatisations";
import { adresseEleves, FILTRES_ELEVES, type FiltreEleves, premier, type ParametresEleves, rechercheElevesSchema } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Élèves" };

const LIBELLE_FILTRE: Record<FiltreEleves, string> = {
  tous: "Tous",
  actifs: "Avec accès",
  bientot: "Expirent bientôt",
  // Accès actif, jamais connecté : la vue d'où l'on renvoie l'invitation en masse
  invitations: "À relancer",
  "sans-acces": "Sans accès",
};
const VIDE_FILTRE: Record<FiltreEleves, string> = {
  tous: "",
  actifs: "Aucun élève n’a d’accès actif.",
  bientot: "Aucun accès ne se termine dans les 30 prochains jours.",
  invitations: `Personne à relancer${FINE}: tous les élèves qui ont un accès se sont déjà connectés.`,
  "sans-acces": "Tous les élèves ont un accès actif.",
};
// Les mêmes, quand la liste est limitée à un groupe d'accès
const VIDE_FILTRE_TAG: Record<FiltreEleves, (tag: string) => string> = {
  tous: (tag) => `Personne n’a encore reçu le groupe d’accès ${guillemets(tag)}. Donnez-le depuis ${guillemets("Inviter un membre")}.`,
  actifs: (tag) => `Aucun élève n’a le groupe d’accès ${guillemets(tag)} en ce moment.`,
  bientot: (tag) => `Aucun accès au groupe ${guillemets(tag)} ne se termine dans les 30 prochains jours.`,
  invitations: (tag) => `Personne à relancer${FINE}: tous les élèves qui ont le groupe d’accès ${guillemets(tag)} se sont déjà connectés.`,
  "sans-acces": (tag) => `Tous les élèves qui ont reçu le groupe d’accès ${guillemets(tag)} l’ont encore.`,
};

// État de l'accès : plus de colonne (2026-11-13), elle disait « À vie » sur presque chaque ligne et répétait les
// pastilles barrées. Seule l'exception reste, un accès qui se termine dans les 30 jours (« Lab jusqu’au 23 nov. »), en
// un point et un mot sous les pastilles ; son origine (achat, import Circle, donné à la main) passe dans l'infobulle et
// pour les lecteurs d'écran.

// Date dans une phrase (« Jusqu’au 23 nov. ») : l'année seulement hors de l'année en cours, le jour jamais séparé de son
// mois en fin de ligne. Une colonne de date suit dateColonne (toujours l'année).
const jour = (d: Date) => dateInsecable(format(d, isThisYear(d) ? "d MMM" : "d MMM yyyy", { locale: fr }));

// `plusieurs` : l'élève a plusieurs tags ; un accès qui se termine nomme alors son tag.
function motEtat(etat: EtatAcces, acces: AccesListe | null, plusieurs: boolean) {
  if (!acces) return "Aucun accès";
  switch (etat) {
    case "expire":
      return `${plusieurs ? `${acces.tag.nom} jusqu’au` : "Jusqu’au"} ${jour(acces.fin!)}`;
    case "retire":
      return `Retiré le ${jour(acces.retireLe!)}`;
    case "termine":
      return `Terminé le ${jour(acces.fin!)}`;
    default:
      if (acces.abonnementStripeId) return acces.echeancesFinPrevue ? "En plusieurs fois" : "Abonnement";
      return acces.fin ? `Jusqu’au ${jour(acces.fin)}` : "À vie";
  }
}

type ParamsEleves = PageProps<"/admin/eleves">["searchParams"];

export default function PageEleves({ searchParams }: PageProps<"/admin/eleves">) {
  return (
    // Page tableau, alignée contre la barre latérale (la fiche et les éditeurs restent en page fiche).
    <main className="grid mx-auto w-full max-w-page-tableau content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteEleves />}>
        <Eleves searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Eleves({ searchParams }: { searchParams: ParamsEleves }) {
  await exigerAdmin();
  const brut = await searchParams;
  const lu = rechercheElevesSchema.parse({
    q: premier(brut.q),
    filtre: premier(brut.filtre),
    tag: premier(brut.tag),
    etiquette: premier(brut.etiquette),
    concerne: premier(brut.concerne),
    page: premier(brut.page),
  });
  const tri = triElevesSchema.parse(premier(brut.tri));
  const [tags, etiquettes, ensemble, concerne] = await Promise.all([
    tagsAcces().then(marquerArchives),
    etiquettesChoix(),
    nombreEleves(),
    libelleConcerne(lu.concerne),
  ]);
  // Un groupe d'accès ou un tag inconnu (supprimé, adresse mal recopiée) est ignoré plutôt que de vider la liste.
  const tag = tags.find((t) => t.cle === lu.tag);
  const etiquette = etiquettes.find((e) => e.id === lu.etiquette);
  const recherche = { ...lu, tag: tag?.cle ?? "", etiquette: etiquette?.id ?? "", concerne: concerne ? lu.concerne : "" };
  const sansPage = { q: recherche.q, filtre: recherche.filtre, tag: recherche.tag, etiquette: recherche.etiquette, concerne: recherche.concerne };
  // Compteurs de la recherche en cours (« zzzz » donne « Tous 0 »), et, en vue « À relancer », ce que la relance du jour ferait.
  const [compteurs, relances] = await Promise.all([
    compteursEleves(recherche.tag, recherche.etiquette, recherche.concerne, recherche.q),
    recherche.filtre === "invitations" ? planRelances(sansPage) : null,
  ]);
  const total = compteurs[recherche.filtre];
  const unite = {
    tous: recherche.q || tag || etiquette ? (total > 1 ? "résultats" : "résultat") : "au total",
    actifs: "avec accès actif",
    bientot: "en fin d’accès",
    invitations: "à relancer",
    "sans-acces": "sans accès",
  }[recherche.filtre];
  const lien = (filtre: typeof recherche.filtre) => avecTri(adresseEleves({ ...sansPage, filtre }), tri);

  return (
    <FournisseurEtiquettes etiquettes={etiquettes}>
      <FournisseurListeEleves>
        {/* Le compteur à côté du titre reste visible quand les filtres sont repliés. */}
        <EntetePage
          titre="Élèves"
          total={total}
          unite={unite}
          className="@max-[420px]:[&>div>div:first-child]:basis-36"
          action={<BoutonInviterMembre tags={tags} />}
          menu={ensemble ? <MenuTagsEnMasse recherche={sansPage} total={compteurs[recherche.filtre]} /> : undefined}
        />

        {ensemble === 0 ? (
          <div className={cn(cardVariants({ variant: "repos" }), "dark:border-line-strong")}>
            <EtatVide Icone={Users} titre="Aucun élève pour l’instant">
              Ils arrivent par un achat ou une invitation
            </EtatVide>
          </div>
        ) : (
          <>
            {concerne ? (
              <p className="flex min-w-0 items-start gap-2.5 rounded-md border border-line bg-surface px-3 py-2 text-sm">
                <Workflow className="mt-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="min-w-0">{concerne}</span>
                  <Link
                    href={avecTri(adresseEleves({ q: recherche.q, filtre: recherche.filtre, tag: recherche.tag, etiquette: recherche.etiquette }), tri)}
                    className="relative cible-tactile font-medium text-accent-text hover:underline hover:decoration-primary/35 hover:underline-offset-3"
                  >
                    Retirer ce filtre
                  </Link>
                </span>
              </p>
            ) : null}
            <BarreEleves
              nombreFiltres={[recherche.filtre !== "tous", tag, etiquette].filter(Boolean).length}
              sansFiltres={avecTri(adresseEleves({ q: recherche.q, concerne: recherche.concerne }), tri)}
              recherche={<RechercheEleves {...sansPage} tri={tri} className="@min-[560px]:max-w-md" />}
              acces={
                <ControleSegmente
                  etiquette="Filtrer par accès"
                  intitule="Accès"
                  actif={recherche.filtre}
                  elements={FILTRES_ELEVES.map((filtre) => ({
                    valeur: filtre,
                    libelle: LIBELLE_FILTRE[filtre],
                    compteur: formaterNombre(compteurs[filtre]),
                    href: lien(filtre),
                  }))}
                />
              }
            >
              <FiltreTag tags={tags} recherche={recherche} tri={tri} />
              <FiltreEtiquette etiquettes={etiquettes} recherche={recherche} tri={tri} />
            </BarreEleves>
            {relances ? (
              <RelanceInvitations
                recherche={{ q: sansPage.q, tag: sansPage.tag, etiquette: sansPage.etiquette, concerne: sansPage.concerne }}
                resume={{
                  candidats: relances.candidats,
                  recents: relances.recents,
                  envoyables: relances.envoyables,
                  restantJour: relances.restantJour,
                  lot: relances.lot.length,
                  invalides: relances.invalides,
                  parJour: relancesParJour(),
                }}
              />
            ) : null}
            {/* Sans clé : pendant une recherche ou un filtre, les lignes restent affichées (atténuées) jusqu'au nouveau rendu. */}
            <Suspense fallback={<SqueletteTableau />}>
              <ZoneResultats>
                <TableauEleves recherche={recherche} tri={tri} tags={tags} nomTag={tag?.nom} />
              </ZoneResultats>
            </Suspense>
          </>
        )}
      </FournisseurListeEleves>
    </FournisseurEtiquettes>
  );
}

// Ce que dit le filtre « concerne » (lien d'une automatisation ou d'un e-mail d'alerte) ; null s'il ne désigne rien.
async function libelleConcerne(concerne: string) {
  const [genre, id] = concerne.split(":");
  if (!id) return null;
  if (genre === "alerte") {
    const alerte = await prisma.alerteAutomatisation.findFirst({
      where: { lot: id },
      select: { envoyeeLe: true, automatisation: { select: { nom: true, declencheur: true } }, source: true },
    });
    if (!alerte) return null;
    const { nom: choisi, declencheur } = alerte.automatisation;
    const nom = choisi ? guillemets(choisi) : `${declencheur ? LIBELLE_DECLENCHEUR[declencheur] : "Automatisation"} ${guillemets(alerte.source)}`;
    return `Membres de l’alerte de l’automatisation ${nom}`;
  }
  const libelle = await libelleAutomatisationParId(id);
  return libelle ? `Membres pour qui l’automatisation ${libelle} a abandonné ces 30 derniers jours` : null;
}

type Ligne = Awaited<ReturnType<typeof listeEleves>>["eleves"][number];

// Ce que chaque rendu (tableau ou carte) affiche d'un élève, calculé une fois.
function preparer(eleve: Ligne, tag: string, maintenant: Date) {
  // Un même tag reçu deux fois (acheté puis retiré, redonné) : une seule puce, la plus favorable.
  const parTag = new Map<string, AccesListe>();
  for (const a of eleve.acces) {
    const deja = parTag.get(a.tag.cle);
    const ouvert = (x: AccesListe) => x.statut === "actif" || x.statut === "fin_programmee";
    if (!deja || (ouvert(a) && !ouvert(deja))) parTag.set(a.tag.cle, a);
  }
  // Le tag filtré en tête de la cellule (D-06), sans repeindre les autres (The Fixed Order Rule).
  const puces = [...parTag.values()].toSorted((a, b) => Number(b.tag.cle === tag) - Number(a.tag.cle === tag));
  // Avec un tag choisi, l'état parle de ce tag.
  const { etat, acces } = etatAcces(tag ? eleve.acces.filter((a) => a.tag.cle === tag) : eleve.acces, maintenant);
  return {
    puces,
    // L'exception seule : un accès ouvert qui se termine dans les 30 jours (les retraits et fins se lisent aux pastilles barrées)
    echeance: etat === "expire" ? { mot: motEtat(etat, acces, !tag && puces.length > 1), origine: acces ? LIBELLE_ORIGINE[acces.origine] : null } : null,
    // null : jamais connecté (dit en toutes lettres, pas en mono)
    activite: !eleve.emailVerified ? null : eleve.activite ? ilYaCourt(eleve.activite, maintenant) : "aucune",
    // Même règle que « Modifiée le » des formations (toujours l'année, REGRESSION-admin-7)
    inscrit: dateColonne(eleve.createdAt),
  };
}

// « Inscrit le » s'efface sous 1 180 px de zone de contenu (requête de conteneur).
const COL_INSCRIT = "hidden @min-[1180px]:table-cell";

// Pastilles des groupes d'accès : deux au plus puis « +N » ; un accès retiré ou terminé est barré et dit tel.
const pastilles = (puces: AccesListe[]) =>
  puces.map((a) => ({
    nom: a.tag.nom,
    couleur: a.tag.couleur,
    inactif: a.statut === "retire" ? ("retiré" as const) : a.statut === "termine" ? ("terminé" as const) : undefined,
  }));

async function TableauEleves({ recherche, tri, tags, nomTag }: { recherche: ParametresEleves; tri: TriEleves; tags: TagAcces[]; nomTag?: string }) {
  // Au téléphone, des pages de 20 : on y vient pour un geste rapide (retrouver un élève, donner un accès).
  const { device } = userAgent({ headers: await headers() });
  const parPage = device.type === "mobile" ? ELEVES_PAR_PAGE_TELEPHONE : ELEVES_PAR_PAGE;
  const { total, page, pages, debut, eleves, maintenant } = await listeEleves(recherche, { tri, parPage });
  const lignes = eleves.map((eleve) => ({ eleve, ...preparer(eleve, recherche.tag, maintenant) }));
  // Vue « À relancer » : tous sont « jamais connecté », la colonne ne dirait rien.
  const avecActivite = recherche.filtre !== "invitations";
  const identite = (eleve: Ligne) => ({ id: eleve.id, nom: eleve.name, email: eleve.email, jamaisConnecte: !eleve.emailVerified });
  const accesLignes = (eleve: Ligne) =>
    eleve.acces.map((a): AccesLigne => ({
      id: a.id,
      tag: a.tag.nom,
      cle: a.tag.cle,
      statut: a.statut,
      origine: LIBELLE_ORIGINE[a.origine],
      finPassee: a.fin !== null && a.fin <= maintenant,
      abonnement: a.abonnementStripeId !== null,
      // Durée d'un accès ouvert (« À vie », « Jusqu’au 23 nov. »), lue dans « Gérer les accès »
      etat: a.statut === "actif" || a.statut === "fin_programmee" ? motEtat("actif", a, false) : undefined,
    }));
  const vide = recherche.q
    ? `Aucun élève ne correspond à ${guillemets(recherche.q)}. Vérifiez l’orthographe ou cherchez par e-mail.`
    : recherche.etiquette
      ? nomTag || recherche.filtre !== "tous"
        ? "Aucun élève ne correspond à ces filtres."
        : `Aucun élève ne porte ce tag. Posez-le depuis la fiche d’un élève, ou sur toute une liste avec ${guillemets("Tags de ces élèves")}.`
      : nomTag
        ? VIDE_FILTRE_TAG[recherche.filtre](nomTag)
        : // Liste limitée par le lien d'une automatisation ou d'une alerte (« concerne ») : sans autre filtre, « Tous »
          // n'avait pas de phrase et le tableau montrait une ligne blanche (2026-12-16).
          VIDE_FILTRE[recherche.filtre] || (recherche.concerne ? "Aucun membre n’est concerné pour l’instant." : "");
  const lienPage = (n: number) => avecTri(adresseEleves({ ...recherche, page: n }), tri);
  const enTete = (colonne: ColonneTriable, libelle: string, className?: string) => (
    <EnteteTri
      colonne={colonne}
      libelle={libelle}
      tri={tri}
      href={avecTri(adresseEleves({ ...recherche, page: 1 }), triSuivant(tri, colonne))}
      className={className}
    />
  );

  return (
    <>
      {/* Écran étroit : la fiche reste le lien de la carte. Le bouton Accès garde sa propre cible. */}
      <ul className={cn(cardVariants({ variant: "cadre" }), "grid gap-px bg-line @min-[760px]:hidden dark:border-line-strong")} aria-label="Liste des élèves">
        {lignes.length ? (
          lignes.map(({ eleve, puces, echeance, activite }) => (
            <CarteEleve key={eleve.id} id={eleve.id} className="relative grid gap-1.5 bg-surface px-ligne py-2.5">
              <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5">
                <AvatarEleve nom={eleve.name} />
                <div className="grid min-w-0">
                  <Link
                    href={`/admin/eleves/${eleve.id}`}
                    className="leading-snug font-semibold [overflow-wrap:anywhere] transition-colors after:absolute after:inset-0 hover:text-accent-text"
                  >
                    {eleve.name}
                  </Link>
                  <span className="texte-meta truncate text-ink-3">{eleve.email}</span>
                </div>
                <BoutonGererAccesCarte eleve={identite(eleve)} acces={accesLignes(eleve)} tags={tags} />
              </div>
              {/* Une seule ligne : groupe, dernière activité, progression (la formation suivie se lit sur la fiche) */}
              <div className="flex min-w-0 items-center gap-2.5">
                {puces.length ? (
                  <span className="flex min-w-0 items-center gap-1">
                    <GroupeTags tags={pastilles(puces.slice(0, 1))} className="min-w-0 flex-nowrap [&>*]:min-w-0" />
                    {puces.length > 1 ? <TagReste noms={puces.slice(1).map((a) => a.tag.nom)} /> : null}
                  </span>
                ) : (
                  <span className="texte-meta min-w-0 truncate text-ink-3">Aucun groupe d’accès</span>
                )}
                {avecActivite ? (
                  <span className="flex-none whitespace-nowrap">
                    <Activite activite={activite} carte />
                  </span>
                ) : null}
                {eleve.progression ? (
                  <span className="ml-auto flex-none">
                    <MiniProgression progression={eleve.progression} />
                  </span>
                ) : null}
              </div>
              {echeance ? <CelluleEtat {...echeance} retour /> : null}
            </CarteEleve>
          ))
        ) : (
          <li className="bg-surface px-ligne py-8 text-center text-sm text-ink-3">{vide}</li>
        )}
      </ul>

      {/* L’adresse sous le nom permet de distinguer deux homonymes. La progression indique la formation suivie,
          qui peut différer des groupes d’accès. Les en-têtes triables changent l’adresse. */}
      <div className={cn(cardVariants({ variant: "cadre" }), "hidden @min-[760px]:block dark:border-line-strong")}>
        <Table etiquette="Liste des élèves" className="table-fixed">
          <colgroup>
            {/* Dès 1 100 px de zone de contenu, l'élève prend la largeur libre (son adresse se lit en entier, revue du
                2026-12-04, D3) et les groupes, une pastille et « +N », une colonne fixe ; en dessous, comme avant. */}
            {/* Sous 1 100 px, la colonne des groupes prend le reste : l'élève à 27 % et la progression à 156 px lui laissent
                180 px à 1 024 px d'écran (124 px avant, toutes les pastilles coupées en « Formatio… », repasse du 2026-12-05). */}
            <col className="w-[27%] @min-[1100px]:w-auto" />
            <col className="@min-[1100px]:w-[232px]" />
            <col className="w-[156px] @min-[1100px]:w-[242px]" />
            {avecActivite ? <col className="w-[148px]" /> : null}
            <col className="hidden w-[120px] @min-[1180px]:table-column" />
            <col className="w-[52px]" />
          </colgroup>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {enTete("nom", "Élève")}
              <TableHead scope="col">Groupes d’accès</TableHead>
              {enTete("progression", "Progression")}
              {avecActivite ? enTete("activite", "Dernière activité") : null}
              {enTete("inscrit", "Inscrit le", COL_INSCRIT)}
              <TableHead scope="col">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lignes.length ? (
              lignes.map(({ eleve, puces, echeance, activite, inscrit }) => (
                <LigneEleve key={eleve.id} id={eleve.id} className="group/ligne relative">
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarEleve nom={eleve.name} />
                      <div className="grid min-w-0 gap-0.5">
                        {/* Toute la ligne ouvre la fiche ; le bouton copier et le menu « … » restent au-dessus du lien. */}
                        <Link
                          href={`/admin/eleves/${eleve.id}`}
                          className="min-w-0 truncate font-medium text-ink transition-colors after:absolute after:inset-0 hover:text-accent-text"
                        >
                          {eleve.name}
                        </Link>
                        <span className="flex min-w-0 items-center gap-0.5">
                          <span className="texte-meta truncate text-ink-3" title={eleve.email}>
                            {eleve.email}
                          </span>
                          {/* Au survol de la ligne sur ordinateur, toujours visible au doigt */}
                          <BoutonCopier
                            valeur={eleve.email}
                            libelle={`Copier l’adresse ${deNom(eleve.name)}`}
                            className="relative z-10 -my-1 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/ligne:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:focus-visible:opacity-100"
                          />
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="grid min-w-0 gap-1">
                      {/* Deux pastilles au plus, puis « +N » (au-delà de deux, la première et le reste) ; sur une
                          ligne dès 1 100 px de zone de contenu, où elles tiennent (une pastille trop longue se coupe),
                          sinon elles passent à la ligne au lieu de s'écraser. */}
                      {puces.length ? (
                        <GroupeTags tags={pastilles(puces)} max={1} className="@min-[1100px]:flex-nowrap @min-[1100px]:[&>*]:min-w-0" />
                      ) : (
                        <span className="texte-meta text-ink-3">Aucun groupe d’accès</span>
                      )}
                      {echeance ? <CelluleEtat {...echeance} /> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    {eleve.progression ? (
                      <span className="block truncate text-xs text-ink-3" title={eleve.progression.titre} aria-hidden="true">
                        {eleve.progression.titre}
                      </span>
                    ) : null}
                    <MiniProgression progression={eleve.progression} />
                  </TableCell>
                  {avecActivite ? (
                    <TableCell>
                      <Activite activite={activite} />
                    </TableCell>
                  ) : null}
                  <TableCell className={COL_INSCRIT}>
                    <span className="donnee text-xs text-ink-2">{inscrit}</span>
                  </TableCell>
                  <TableCell className="relative z-10 py-0 text-right">
                    <ActionsEleve eleve={identite(eleve)} acces={accesLignes(eleve)} tags={tags} />
                  </TableCell>
                </LigneEleve>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="px-3.5 py-8 text-center whitespace-normal text-ink-3">
                  {vide}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination
        total={total}
        debut={debut}
        affiches={eleves.length}
        page={page}
        pages={pages}
        lienPage={lienPage}
        precedente={page > 1 ? lienPage(page - 1) : null}
        suivante={page < pages ? lienPage(page + 1) : null}
      />
    </>
  );
}

// En-tête de colonne triable : un lien qui trie la liste (dans l'adresse) et la flèche du sens en cours ; une colonne
// qui ne trie pas montre deux chevrons pâles au survol et au focus. `aria-sort` dit le tri aux lecteurs d'écran.
const DIT_SENS: Record<ColonneTriable, { descending: string; ascending: string }> = {
  nom: { ascending: "de A à Z", descending: "de Z à A" },
  progression: { descending: "la plus avancée d’abord", ascending: "la moins avancée d’abord" },
  activite: { descending: "la plus récente d’abord", ascending: "la plus ancienne d’abord" },
  inscrit: { descending: "les derniers inscrits d’abord", ascending: "les premiers inscrits d’abord" },
};

function EnteteTri({ colonne, libelle, tri, href, className }: { colonne: ColonneTriable; libelle: string; tri: TriEleves; href: string; className?: string }) {
  const sens = sensDe(tri, colonne);
  const prochain = sensDe(triSuivant(tri, colonne), colonne) ?? "descending";
  const Icone = sens === "ascending" ? ArrowUp : sens === "descending" ? ArrowDown : ChevronsUpDown;
  return (
    <TableHead scope="col" aria-sort={sens ?? undefined} className={className}>
      <Link
        href={href}
        scroll={false}
        aria-label={`${libelle}, trier ${DIT_SENS[colonne][prochain]}`}
        className={cn("group/tri -mx-1 inline-flex items-center gap-1 rounded-xs px-1 transition-colors hover:text-ink", sens && "text-ink")}
      >
        {libelle}
        <Icone
          className={cn(
            "size-3.5",
            sens ? "text-ink" : "text-ink-3 opacity-0 transition-opacity group-hover/tri:opacity-100 group-focus-visible/tri:opacity-100",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </Link>
    </TableHead>
  );
}

// Avatar de 30 px à la teinte pastel de l'élève `petit` : 24 px, dans les lignes d'une seule ligne de texte du tableau
// ; 30 px dans les cartes du téléphone.
function AvatarEleve({ nom, petit = false }: { nom: string; petit?: boolean }) {
  return (
    <Avatar aria-hidden="true" className={petit ? "size-6" : "size-[30px]"}>
      <AvatarFallback className={cn(petit ? "text-[0.6875rem]" : "text-[0.71875rem]", teinteAvatar(nom))}>{initiales(nom)}</AvatarFallback>
    </Avatar>
  );
}

// La formation suivie est la dernière où l’élève est passé, comme sur sa fiche.
function MiniProgression({ progression }: { progression: ProgressionFormation | null }) {
  if (!progression) {
    return (
      <span className="donnee text-xs text-ink-3" title="Aucune formation suivie">
        –<span className="sr-only">Aucune formation suivie</span>
      </span>
    );
  }
  const valeur = Math.round((progression.terminees / progression.total) * 100);
  return (
    <div className="grid shrink-0 grid-cols-[32px_auto] items-center gap-1.5 @min-[760px]:gap-2 @min-[760px]:grid-cols-[70px_auto]" title={progression.titre}>
      <Progress value={valeur} aria-label={`Progression dans ${progression.titre}`}>
        <ProgressTrack className="h-[5px]">
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>
      <span className="donnee text-xs text-ink-2">{pourcentage(valeur)}</span>
    </div>
  );
}

// Dernière activité (« il y a 5 jours », « hier ») : les chiffres en mono, les mots en Inter ; « jamais connecté » en
// encre 3. `carte` (téléphone) : la carte n'a pas l'en-tête « Dernière activité » du tableau, la ligne se dit donc en
// entier (« Vu il y a 17 h », « Aucune activité », « Jamais connecté »).
function Activite({ activite, carte }: { activite: string | null; carte?: boolean }) {
  if (activite === null) return <span className="texte-meta text-ink-3">{carte ? "Jamais connecté" : "jamais connecté"}</span>;
  if (carte && activite === "aucune") return <span className="texte-meta text-ink-3">Aucune activité</span>;
  return (
    <span className="texte-meta text-ink-2">
      {carte ? "Vu " : null}
      {activite.split(/(\d+)/).map((morceau, i) =>
        i % 2 ? (
          <span key={i} className="donnee text-xs">
            {morceau}
          </span>
        ) : (
          morceau
        ),
      )}
    </span>
  );
}

// Échéance proche d'un accès (« Jusqu’au 23 nov. »). `retour` : sur une carte, le mot passe à la ligne au lieu d'être coupé.
function CelluleEtat({ mot, origine, retour }: { mot: string; origine: string | null; retour?: boolean }) {
  return (
    <span className="grid min-w-0" title={origine ? `${mot} · ${origine}` : mot}>
      <Etat ton="attention" className={retour ? "whitespace-normal [&>span]:whitespace-normal" : undefined}>
        {mot}
        {origine ? <span className="sr-only">, {origine}</span> : null}
      </Etat>
    </span>
  );
}

// Aux dimensions du tableau (zéro saut à l'arrivée des lignes) ; cartes sous 760 px de contenu.
function SqueletteTableau() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        Chargement des élèves…
      </p>
      <div className={cn(cardVariants({ variant: "cadre" }), "grid gap-px bg-line @min-[760px]:hidden dark:border-line-strong")}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-1.5 bg-surface px-ligne py-2.5">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-[30px] rounded-full" />
              <div className="grid flex-1 gap-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-52 max-w-full" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-6 w-32 rounded-full" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
      <div className={cn(cardVariants({ variant: "cadre" }), "hidden @min-[760px]:grid dark:border-line-strong")}>
        {/* Aux mesures du vrai tableau (2026-12-16) : en-tête et cellules par les jetons de densité, une ligne par élève
            (pastille de 24 px, nom et adresse côte à côte). Avant, chaque ligne faisait 55 px pour 41 à l'arrivée. */}
        <Skeleton className="h-(--entete-tableau) rounded-none bg-surface-2" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="grid grid-cols-[25%_minmax(0,1fr)_184px_148px_52px] items-center border-t border-line px-3.5 py-(--cellule-y) @min-[1100px]:grid-cols-[minmax(0,1fr)_232px_156px_148px_52px] @min-[1180px]:grid-cols-[minmax(0,1fr)_232px_156px_148px_120px_52px]"
          >
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-6 rounded-full" />
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="hidden h-3 w-40 @min-[1100px]:block" />
            </div>
            <Skeleton className="h-5 w-28 rounded-full" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-[5px] w-[70px]" />
              <Skeleton className="h-3 w-7" />
            </div>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="hidden h-3 w-20 @min-[1180px]:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SqueletteEleves() {
  return (
    <>
      <div className="grid gap-y-5" aria-busy="true">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-8 w-32" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-44 @max-[560px]:size-9" />
            <Skeleton className="size-8 @max-[560px]:size-9" />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-11 min-w-0 flex-1 @min-[560px]:max-w-md" />
        <Skeleton className="h-11 w-24 @min-[560px]:w-40" />
      </div>
      <Skeleton className="h-[38px] w-[560px] max-w-full rounded-controle @max-[560px]:hidden" />
      <SqueletteTableau />
    </>
  );
}
