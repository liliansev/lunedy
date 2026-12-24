import { format, isThisYear } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  FileCheck,
  FileDown,
  HelpCircle,
  KeyRound,
  type LucideIcon,
  Mail,
  MessageSquare,
  Tag as IconeTag,
  Workflow,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { type AccesLigne, BoutonGererAccesEleve, BoutonRenvoyerLien, BoutonVoirCommeEleve } from "@/components/admin/actions-eleve";
import { BoutonCopier } from "@/components/admin/copier";
import { CarteFiche, RETRAIT_CARTE_FICHE } from "@/components/admin/eleves/carte-fiche";
import { MenuEleve } from "@/components/admin/eleves/menu-eleve";
import { NomEleve } from "@/components/admin/eleves/nom-eleve";
import { NotesEleve } from "@/components/admin/eleves/notes-eleve";
import { TagsEleve } from "@/components/admin/eleves/tags-eleve";
import { FournisseurEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { ProgressionFormations, SuiviFormations } from "@/components/admin/eleves/progression-eleve";
import { Etat, type TonEtat } from "@/components/etat";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/admin/controles";
import { cardVariants } from "@/components/ui/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { eleveDeTest } from "@/lib/apercu";
import { freinSuppression, REFUS_SUPPRESSION_ADMIN } from "@/lib/compte";
import { type DerniereActivite, JOURS_BIENTOT, LIBELLE_ORIGINE, tagsAcces } from "@/lib/eleves";
import { etiquettesChoix, etiquettesDuMembre } from "@/lib/etiquettes";
import { type EvenementActivite, ficheEleve } from "@/lib/fiche-eleve";
import { notesDeLEleve } from "@/lib/notes-fiche";
import { partiesParis } from "@/lib/heure-paris";
import { deNom, initiales, teinteAvatar } from "@/lib/initiales";
import { prisma } from "@/lib/db";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { marquerArchives } from "@/lib/tags";
import { ilYa } from "@/lib/date-relative";
import { dateInsecable, FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { marque } from "@/lib/marque";
import { Tag } from "@/components/tag";

// Titre de l'onglet au nom de l'élève (F-35) ; un visiteur qui n'est pas admin n'apprend rien.
// « 3 nov. à 14:20 », heure de Paris
const FORMAT_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function quandParis(d: Date) {
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} à ${p.hour}:${p.minute}`;
}

export async function generateMetadata({ params }: PageProps<"/admin/eleves/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Fiche élève" };
  const { id } = await params;
  const eleve = await prisma.user.findUnique({ where: { id }, select: { name: true } });
  // Élève supprimé (ou adresse fausse) : la page introuvable de la fiche (not-found.tsx), qui le dit.
  if (!eleve) notFound();
  return { title: `${eleve.name} · Fiche élève` };
}

const ICONE: Record<EvenementActivite["genre"], LucideIcon> = {
  lecon: Check,
  quiz: HelpCircle,
  commentaire: MessageSquare,
  atelier: Wrench,
  acces: KeyRound,
  document: FileCheck,
  tag: IconeTag,
  automatisation: Workflow,
  email: Mail,
};
// Le fil montre les plus récents ; le reste se déplie (D-18).
const EVENEMENTS_VISIBLES = 6;

const jourCourt = (d: Date) => dateInsecable(format(d, isThisYear(d) ? "do MMM" : "do MMM yyyy", { locale: fr }));
const jourLong = (d: Date) => dateInsecable(format(d, isThisYear(d) ? "do MMMM" : "do MMMM yyyy", { locale: fr }));

// Jour d'un événement du fil, en heure de Paris : « Aujourd’hui », « Hier », « 24 oct. ».
function libelleJour(jour: string, maintenant: Date) {
  const ecart = Math.round((Date.parse(`${partiesParis(maintenant).jour}T00:00:00Z`) - Date.parse(`${jour}T00:00:00Z`)) / 86_400_000);
  if (ecart <= 0) return "Aujourd’hui";
  if (ecart === 1) return "Hier";
  return jourCourt(new Date(`${jour}T12:00:00Z`));
}

// Même vocabulaire que LIBELLE_ORIGINE (lib/eleves.ts) : « donné à la main » pour un accès donné par l'équipe.
const VERBE_ORIGINE = {
  ACHAT: "acheté le",
  IMPORT_CIRCLE: marque.circle ? "importé de Circle le" : "importé le",
  MANUEL: "donné à la main le",
  AUTOMATISATION: "donné par une automatisation le",
} as const;

export default function PageFicheEleve({ params }: PageProps<"/admin/eleves/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Link href="/admin/eleves" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Élèves
      </Link>
      <Suspense fallback={<SqueletteFiche />}>
        <Fiche params={params} />
      </Suspense>
    </main>
  );
}

type AccesFiche = NonNullable<Awaited<ReturnType<typeof ficheEleve>>>["acces"][number];
const ouvert = (a: AccesFiche) => a.statut === "actif" || a.statut === "fin_programmee";
// Instant où un accès s'est fermé (ou a commencé, s'il est ouvert) : sert à ranger l'historique, le plus récent d'abord.
const instant = (a: AccesFiche) => (a.retireLe ?? (a.fin && !ouvert(a) ? a.fin : a.debut)).getTime();

// Une ligne par groupe d'accès : l'accès en cours (le plus durable des ouverts), sinon le dernier fermé. Les autres
// accès du même groupe (achat retiré puis redonné, import Circle doublé d'un achat) passent dans l'historique.
// Les groupes ouverts d'abord, dans l'ordre où l'élève les a reçus.
function regrouper(acces: AccesFiche[]) {
  const parGroupe = new Map<string, AccesFiche[]>();
  for (const a of acces) parGroupe.set(a.tag.cle, [...(parGroupe.get(a.tag.cle) ?? []), a]);
  const lignes = [...parGroupe.values()].map((liste) => {
    const ouverts = liste.filter(ouvert);
    const courant = ouverts.length
      ? ouverts.reduce((m, a) => (!m.fin ? m : !a.fin || a.fin > m.fin ? a : m))
      : liste.reduce((m, a) => (instant(a) > instant(m) ? a : m));
    return { courant, precedents: liste.filter((a) => a !== courant) };
  });
  return {
    lignes: lignes.toSorted((a, b) => Number(ouvert(b.courant)) - Number(ouvert(a.courant))),
    historique: lignes.flatMap((l) => l.precedents).toSorted((a, b) => instant(b) - instant(a)),
  };
}

// Durée d'un accès ouvert, en un mot ou une date (paiement en plusieurs fois : relié à son abonnement tant que les
// échéances courent, détaché une fois payé).
function duree(a: AccesFiche) {
  if (a.echeancesFinPrevue) return a.abonnementStripeId ? `En plusieurs fois, jusqu’au ${jourLong(a.echeancesFinPrevue)}` : "À vie, payé en plusieurs fois";
  if (a.abonnementStripeId) return "Abonnement";
  return a.fin ? `Jusqu’au ${jourLong(a.fin)}` : "À vie";
}

// État d'un accès en un point et un mot, son origine en détail : « ● À vie · acheté le 27 octobre ».
function EtatAcces({ a, limiteBientot }: { a: AccesFiche; limiteBientot: number }) {
  const bientot = ouvert(a) && a.fin !== null && a.fin.getTime() <= limiteBientot;
  const [ton, mot]: [TonEtat, string] =
    a.statut === "retire" && a.retireLe
      ? ["erreur", `Retiré le ${jourLong(a.retireLe)}`]
      : a.statut === "termine" && a.fin
        ? ["neutre", `Terminé le ${jourLong(a.fin)}`]
        : bientot && a.fin
          ? ["attention", `Se termine le ${jourLong(a.fin)}`]
          : ["succes", duree(a)];
  return (
    <Etat ton={ton} multiligne detail={`${VERBE_ORIGINE[a.origine]} ${jourLong(a.debut)}`}>
      {mot}
    </Etat>
  );
}

// Fiche : l'élève en en-tête de page, hors de toute carte (avatar, nom, adresse, ligne de méta, ses deux actions en
// boutons contour à droite), puis deux colonnes de cartes dès 880 px : à gauche, la plus large, ce qu'il fait
// (Progression, Activité récente) ; à droite ce que l'équipe règle (Accès, Tags, Automatisations en cours, Notes). Au
// téléphone, une colonne dans l'ordre d'un geste rapide : qui, accès, progression, tags, automatisations, notes,
// activité ; les deux colonnes s'effacent (display: contents) et chaque carte prend son rang (order), l'ordre du
// clavier reste celui des colonnes. Pas de tuiles de chiffres (2026-11-13) : la dernière visite et le nombre de
// questions tiennent dans la ligne de méta, les leçons faites dans Progression.
const COLONNES = "flex flex-col gap-4 @min-[880px]:grid @min-[880px]:grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)] @min-[880px]:items-start @min-[880px]:gap-5";
const COLONNE = "contents @min-[880px]:grid @min-[880px]:min-w-0 @min-[880px]:content-start @min-[880px]:gap-5";
const CARTE = "min-w-0 @min-[880px]:order-none";
// En-tête : l'élève, puis les boutons et le menu « … » sur la même rangée dès 880 px de contenu ; en dessous, le menu
// reste en haut à droite, à côté du nom, et les boutons prennent une seconde rangée.
const ENTETE = "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-4 @min-[880px]:grid-cols-[minmax(0,1fr)_auto_auto]";
const ACTIONS_ENTETE = "col-span-2 row-start-2 flex flex-wrap items-center gap-2 @min-[880px]:col-span-1 @min-[880px]:col-start-2 @min-[880px]:row-start-1";
const MENU_ENTETE = "col-start-2 row-start-1 @min-[880px]:col-start-3";
// Ligne d'une carte : d'un bord à l'autre, séparée de la précédente par un filet.
const LIGNE = cn(RETRAIT_CARTE_FICHE, "border-t border-line");

async function Fiche({ params }: Pick<PageProps<"/admin/eleves/[id]">, "params">) {
  await exigerAdmin();
  const { id } = await params;
  const [fiche, tags, etiquettes, poses, notes, frein, deTest] = await Promise.all([
    ficheEleve(id),
    tagsAcces().then(marquerArchives),
    etiquettesChoix(),
    etiquettesDuMembre(id),
    notesDeLEleve(id),
    freinSuppression(id),
    eleveDeTest(),
  ]);
  if (!fiche) notFound();
  const { maintenant } = fiche;
  const eleve = { id: fiche.id, nom: fiche.nom, email: fiche.email, jamaisConnecte: fiche.jamaisConnecte };
  const limiteBientot = maintenant.getTime() + JOURS_BIENTOT * 86_400_000;
  const { lignes, historique } = regrouper(fiche.acces);
  const accesOuvert = lignes.some((l) => ouvert(l.courant));
  const ligneMenu = (a: AccesFiche): AccesLigne => ({
    id: a.id,
    tag: a.tag.nom,
    cle: a.tag.cle,
    statut: a.statut,
    origine: LIBELLE_ORIGINE[a.origine],
    finPassee: a.finPassee,
    abonnement: a.abonnementStripeId !== null,
    etat: ouvert(a) ? duree(a) : undefined,
  });

  return (
    <FournisseurEtiquettes etiquettes={etiquettes}>
      <SuiviFormations formations={fiche.progression} suivie={fiche.suivie}>
        {/* L'élève à gauche, le menu « … » en haut à droite ; au téléphone, les boutons passent sur une seconde rangée,
            toute la largeur, et le menu reste à côté du nom. */}
        <header className={ENTETE}>
          <div className="col-start-1 row-start-1 flex min-w-0 items-start gap-3.5">
            <Avatar size="lg" aria-hidden="true">
              <AvatarFallback className={teinteAvatar(fiche.nom)}>{initiales(fiche.nom)}</AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 gap-0.5">
              <NomEleve id={fiche.id} nom={fiche.nom} />
              <span className="flex min-w-0 items-center gap-0.5 text-sm text-ink-2">
                <span className="truncate">{fiche.email}</span>
                <BoutonCopier valeur={fiche.email} libelle={`Copier l’adresse ${deNom(fiche.nom)}`} />
              </span>
              <p className="text-sm text-ink-3">
                {fiche.admin ? "Administrateur" : "Élève"} depuis le {jourLong(fiche.depuis)}
                {" · "}
                {fiche.jamaisConnecte ? "jamais connecté" : <DerniereVisite activite={fiche.derniereActivite} maintenant={maintenant} />}
                {fiche.questions ? ` · ${formaterNombre(fiche.questions)}${INSECABLE}question${fiche.questions > 1 ? "s" : ""}` : ""}
              </p>
            </div>
          </div>
          {accesOuvert || !fiche.admin ? (
            <div className={ACTIONS_ENTETE}>
              {accesOuvert ? <BoutonRenvoyerLien eleve={eleve} /> : null}
              {/* L'aperçu ne montre que des comptes d'élèves (lib/apercu.ts, preparerMiroir) */}
              {fiche.admin ? null : <BoutonVoirCommeEleve eleve={eleve} />}
            </div>
          ) : null}
          <div className={MENU_ENTETE}>
            <MenuEleve
              eleve={{ id: fiche.id, nom: fiche.nom, email: fiche.email }}
              adresseModifiable={!fiche.admin}
              refusSuppression={frein ? REFUS_SUPPRESSION_ADMIN[frein] : null}
              eleveDeTest={deTest?.id === fiche.id}
            />
          </div>
        </header>

        <div className={COLONNES}>
          <div className={COLONNE}>
            <CarteFiche id="titre-progression" titre="Progression" className={cn(CARTE, "order-2")}>
              <ProgressionFormations />
            </CarteFiche>

            <CarteFiche
              id="titre-activite"
              titre="Activité récente"
              className={cn(CARTE, "order-6")}
              action={
                // Preuve d'assiduité pour un organisme de formation (CPF) : présence, leçons, vidéos, quiz, ateliers, accès
                <a
                  href={`/api/admin/eleves/${fiche.id}/assiduite`}
                  download
                  className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-my-1.5 -mr-3.5 flex-none")}
                >
                  <FileDown strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Relevé d’assiduité<span className="@max-[560px]:sr-only"> (CSV)</span>
                  </span>
                </a>
              }
            >
              <div className={cn(LIGNE, "pb-3")}>
                {fiche.activite.length ? (
                  <>
                    <Fil evenements={fiche.activite.slice(0, EVENEMENTS_VISIBLES)} maintenant={maintenant} />
                    {fiche.activite.length > EVENEMENTS_VISIBLES ? (
                      <Collapsible>
                        <CollapsiblePanel>
                          <Fil
                            evenements={fiche.activite.slice(EVENEMENTS_VISIBLES)}
                            maintenant={maintenant}
                            jourPrecedent={partiesParis(new Date(fiche.activite[EVENEMENTS_VISIBLES - 1].date)).jour}
                          />
                        </CollapsiblePanel>
                        <CollapsibleTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "group/plus mt-1 -ml-3.5")}>
                          <span className="group-data-open/plus:hidden">Voir plus d’activité</span>
                          <span className="hidden group-data-open/plus:inline">Voir moins</span>
                          <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        </CollapsibleTrigger>
                      </Collapsible>
                    ) : null}
                  </>
                ) : (
                  <p className="pt-3.5 pb-0.5 text-sm text-ink-3">Rien pour l’instant</p>
                )}
              </div>
            </CarteFiche>
          </div>

          <div className={COLONNE}>
            <CarteFiche
              id="titre-acces"
              titre="Accès"
              className={cn(CARTE, "order-1")}
              action={<BoutonGererAccesEleve eleve={eleve} acces={fiche.acces.map(ligneMenu)} tags={tags} />}
            >
              {lignes.length ? (
                <ul className="grid">
                  {lignes.map(({ courant: a }) => (
                    <li key={a.id} className={cn(LIGNE, "grid gap-y-1.5 py-3.5")}>
                      <Tag nom={a.tag.nom} couleur={a.tag.couleur} inactif={!ouvert(a)} className="max-w-full justify-self-start" />
                      <EtatAcces a={a} limiteBientot={limiteBientot} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={cn(LIGNE, "py-3.5 text-sm text-ink-3")}>Aucun accès pour l’instant</p>
              )}
              {historique.length ? (
                <Collapsible className="border-t border-line">
                  <div className={cn(RETRAIT_CARTE_FICHE, "py-1.5")}>
                    <CollapsibleTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "group/hist -ml-3.5")}>
                      Historique{FINE}: {formaterNombre(historique.length)} accès précédent{historique.length > 1 ? "s" : ""}
                      <ChevronDown data-chevron className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </CollapsibleTrigger>
                  </div>
                  <CollapsiblePanel>
                    <ul className="grid" aria-label="Accès précédents">
                      {historique.map((a) => (
                        <li key={a.id} className={cn(LIGNE, "grid gap-y-1.5 py-3")}>
                          <Tag nom={a.tag.nom} couleur={a.tag.couleur} inactif className="max-w-full justify-self-start" />
                          <EtatAcces a={a} limiteBientot={limiteBientot} />
                        </li>
                      ))}
                    </ul>
                  </CollapsiblePanel>
                </Collapsible>
              ) : null}
            </CarteFiche>

            <TagsEleve
              className={cn(CARTE, "order-3")}
              eleve={{ id: fiche.id, nom: fiche.nom }}
              poses={poses.map((p) => ({ id: p.etiquette.id, nom: p.etiquette.nom, couleur: p.etiquette.couleur }))}
            />

            {fiche.automatisationsEnCours.length ? (
              <CarteFiche id="titre-workflows" titre="Automatisations en cours" className={cn(CARTE, "order-4")}>
                <ul className="grid">
                  {fiche.automatisationsEnCours.map((x) => (
                    <li key={x.id} className={cn(LIGNE, "flex min-w-0 items-start gap-2.5 py-3 text-sm")}>
                      <Workflow className="mt-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                      <span className="grid min-w-0 gap-0.5">
                        <Link
                          href={`/admin/automatisations/${x.automatisationId}`}
                          className="relative truncate font-medium text-ink hover:underline hover:decoration-primary/35 hover:underline-offset-3 pointer-coarse:-my-3 pointer-coarse:py-3"
                        >
                          {x.nom}
                        </Link>
                        <span className="texte-meta text-ink-3">
                          {x.etat.genre === "attente"
                            ? `${x.etape ?? "Attente"}, reprise le ${quandParis(x.etat.reprise)}`
                            : x.etat.genre === "essai"
                              ? `${x.etape ? `${x.etape}${FINE}: ` : ""}nouvel essai le ${quandParis(x.etat.reprise)}${x.etat.erreur ? ` (${x.etat.erreur.replace(/\.$/, "")})` : ""}`
                              : x.etat.genre === "report"
                                ? `${x.etape ? `${x.etape}, ` : ""}e-mail retenu par le quota du jour, reprise le ${quandParis(x.etat.reprise)}`
                                : "En train d’avancer"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </CarteFiche>
            ) : null}

            <NotesEleve className={cn(CARTE, "order-5")} eleve={{ id: fiche.id, nom: fiche.nom }} notes={notes} />
          </div>
        </div>
      </SuiviFormations>
    </FournisseurEtiquettes>
  );
}

// Fil d'activité : tuiles d'icône de 28 px reliées par le fil au repos, séparées par jour (surtitre), heure en mono 11
// px. Un événement système a une tuile au contour neutre.
function Fil({ evenements, maintenant, jourPrecedent }: { evenements: EvenementActivite[]; maintenant: Date; jourPrecedent?: string }) {
  const jours: { jour: string; evenements: EvenementActivite[] }[] = [];
  for (const e of evenements) {
    const jour = partiesParis(new Date(e.date)).jour;
    const dernier = jours.at(-1);
    if (dernier?.jour === jour) dernier.evenements.push(e);
    else jours.push({ jour, evenements: [e] });
  }
  return (
    <div className="grid">
      {jours.map(({ jour, evenements: liste }) => (
        <div key={jour} className="grid">
          {jour !== jourPrecedent ? <h3 className="surtitre pt-3 pb-1">{libelleJour(jour, maintenant)}</h3> : null}
          <ol className="grid">
            {liste.map((a, i) => {
              const Icone = ICONE[a.genre];
              return (
                <li key={a.id} className="relative grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3 py-2.5 text-sm">
                  {i < liste.length - 1 ? <span className="absolute top-10 -bottom-2 left-[13px] w-0.5 bg-wire-idle" aria-hidden="true" /> : null}
                  <span
                    className={cn(
                      "relative z-[1] grid size-7 place-items-center rounded-controle",
                      a.systeme ? "border border-line-strong bg-surface text-ink-3" : "bg-marque-voile text-marque-texte",
                    )}
                    aria-hidden="true"
                  >
                    <Icone className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <div className="grid gap-0.5 pt-1">
                    <span>{a.texte}</span>
                    <time dateTime={a.date} className="donnee text-xs text-ink-3">
                      {partiesParis(new Date(a.date)).heure}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

// « vu il y a 6 h », « vu hier », « vu à l’instant » (lib/date-relative.ts, écriture unique du produit), les chiffres en
// mono ; « aucune visite » quand l'élève s'est connecté sans ouvrir de leçon.
function DerniereVisite({ activite, maintenant }: { activite: DerniereActivite | null; maintenant: Date }) {
  if (!activite) return <>aucune visite</>;
  const texte = ilYa(activite.date, maintenant, { precise: activite.precise });
  return (
    <time dateTime={activite.date.toISOString()}>
      vu{" "}
      {texte.split(/(\d+)/).map((morceau, i) =>
        i % 2 ? (
          <span key={i} className="donnee text-[0.8125rem]">
            {morceau}
          </span>
        ) : (
          morceau
        ),
      )}
    </time>
  );
}

function SqueletteFiche() {
  const carte = (hauteur: string) => (
    <div className={cn(cardVariants({ variant: "cadre" }), "gap-4 p-carte dark:border-line-strong")}>
      <Skeleton className="h-5 w-32" />
      <Skeleton className={cn("rounded-lg", hauteur)} />
    </div>
  );
  return (
    <div className="grid gap-5" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de la fiche…
      </p>
      <div className="flex items-start gap-3.5">
        <Skeleton className="size-12 rounded-full" />
        <div className="grid min-w-0 flex-1 gap-2 pt-1">
          <Skeleton className="h-6 w-56 max-w-full" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
          <Skeleton className="h-3.5 w-48 max-w-full" />
        </div>
        <Skeleton className="size-8 shrink-0 rounded-full" />
      </div>
      <div className={COLONNES}>
        <div className={COLONNE}>
          <div className={cn(CARTE, "order-2")}>{carte("h-40")}</div>
          <div className={cn(CARTE, "order-6")}>{carte("h-56")}</div>
        </div>
        <div className={COLONNE}>
          <div className={cn(CARTE, "order-1")}>{carte("h-24")}</div>
          <div className={cn(CARTE, "order-3")}>{carte("h-10")}</div>
          <div className={cn(CARTE, "order-5")}>{carte("h-24")}</div>
        </div>
      </div>
    </div>
  );
}
