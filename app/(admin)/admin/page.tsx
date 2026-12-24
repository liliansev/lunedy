import {
  ArrowRight,
  CalendarClock,
  ChevronRight,
  CircleCheck,
  FilePen,
  Lightbulb,
  type LucideIcon,
  MailWarning,
  MessageSquare,
  MessageSquareWarning,
  Radio,
  ReceiptText,
  Search,
  Signature,
  UserPlus,
  Workflow,
  Wrench,
} from "lucide-react";
import { creemActif } from "@/lib/creem";
import { clientStripe } from "@/lib/stripe";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { cache, type ReactNode, Suspense } from "react";
import { buttonVariants, Input } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import { GRILLE_INDICATEURS, Tuile } from "@/components/admin/statistiques/tuile-indicateur";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Scene } from "@/components/scene";
import { GroupeTags } from "@/components/tag";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { buttonVariants as boutonScene } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type Arrivee,
  aTraiter,
  type CreneauVedette,
  derniersInscrits,
  type OffreEnVente,
  offresEnVente,
  prochainCreneau,
  type ProchainLive,
  prochainLive,
} from "@/lib/accueil-admin";
import { ilYa } from "@/lib/date-relative";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { lireFonctions } from "@/lib/fonctions";
import { momentDuJour } from "@/lib/heure-paris";
import type { FeuilleASigner } from "@/lib/qualiopi/a-traiter";
import { exigerAdmin } from "@/lib/session";
import { indicateurs } from "@/lib/statistiques";
import { dateInsecable, formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Accueil" };

// Accueil de l'administration. Avant, /admin ouvrait la liste des élèves, passée à /admin/eleves (proxy.ts y renvoie
// les anciennes adresses de la liste). L'ordre suit ce qu'on vient y chercher : le créneau de session en cours ou à venir
// sur la couverture, ce qui attend une action, le live à côté ; puis la semaine en quatre chiffres (la courbe est dans
// Statistiques) ; enfin les offres en vente, s'il y en a, et les derniers inscrits. Pas de chiffre d'affaires : le
// LMS ne garde pas les montants payés. Chaque bloc arrive seul (Suspense) : un bloc lent ne retient pas les autres.

const FUSEAU = "Europe/Paris";
const JOUR_DU_JOUR = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long" });
const JOUR_LIVE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long", day: "numeric", month: "long" });
const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const JOUR_COURT = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, day: "numeric", month: "short" });
const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

// Cartes de l'accueil : filet seul (pas d'ombre dans l'admin), coins de 18 px comme les listes.
const CARTE = "gap-0 py-0 dark:border-line-strong";
// Ligne cliquable d'une liste de carte : toute la ligne est le lien (lien étendu), survol au fond. Au clavier, l'anneau
// se dessine sur la ligne entière (le `::after` étiré), rentré de 2 px : le fond de survol seul (1,1:1) ne disait pas où est le focus.
const LIGNE =
  "relative flex min-w-0 items-center gap-3 border-t border-line px-carte py-3 transition-colors duration-150 ease-fil hover:bg-hover has-[a:focus-visible]:bg-hover";
const PILE = "grid min-w-0 gap-4 max-sm:gap-3 @min-[840px]:gap-5";
const LIEN_ETENDU =
  "outline-none after:absolute after:inset-0 focus-clavier:after:rounded-sm focus-clavier:after:outline-2 focus-clavier:after:-outline-offset-2 focus-clavier:after:outline-(color:--anneau)";

export default async function PageAccueilAdmin() {
  const { lives } = await lireFonctions();
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu max-sm:gap-3 sm:px-5">
      <div className="grid items-center gap-3 @min-[660px]:grid-cols-[1fr_21rem]">
        <EntetePage
          titre="Accueil"
          className="@max-[660px]:[&>div>div]:flex @max-[660px]:[&>div>div]:items-center @max-[660px]:[&>div>div]:justify-between"
          description={
            <Suspense fallback={<span className="invisible">Aujourd’hui</span>}>
              <DateDuJour />
            </Suspense>
          }
        />
        <Form action="/admin/eleves" role="search" aria-label="Élèves" className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <Input
            name="q"
            type="search"
            maxLength={120}
            autoComplete="off"
            aria-label="Nom ou e-mail de l’élève"
            placeholder="Trouver un élève"
            className="h-11 pr-12 pl-10 max-sm:h-9"
          />
          <button
            type="submit"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "absolute top-0 right-0 size-11 max-sm:size-9")}
            aria-label="Rechercher dans les élèves"
          >
            <ArrowRight strokeWidth={1.75} aria-hidden="true" />
          </button>
        </Form>
      </div>

      <div className="grid items-start gap-4 max-sm:gap-3 @min-[840px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] @min-[840px]:gap-5">
        <Suspense fallback={<SqueletteTete lives={lives} />}>
          <Tete lives={lives} />
        </Suspense>
      </div>

      <Suspense fallback={<SqueletteSemaine />}>
        <BlocSemaine />
      </Suspense>

      <div className="grid items-start gap-6 max-sm:gap-3 @min-[960px]:has-[>:nth-child(2)]:grid-cols-2">
        <Suspense fallback={null}>
          <BlocOffres />
        </Suspense>
        <Suspense fallback={<SqueletteCarte titre="Derniers inscrits" lignes={4} />}>
          <BlocInscrits />
        </Suspense>
      </div>
    </main>
  );
}

async function DateDuJour() {
  await connection();
  return <>{majuscule(dateInsecable(JOUR_DU_JOUR.format(new Date())))}</>;
}

// En-tête d'une carte : son titre, et à droite le lien vers la page complète. 20 px au-dessus, 16 dessous : le titre
// se lit au milieu de sa bande, au-dessus du filet de la première ligne (il tombait à 32 px du haut pour 12 du filet,
// 2026-12-16).
function EnteteCarte({ id, titre, lien, children }: { id: string; titre: string; lien?: { href: string; libelle: string }; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-carte pt-5 pb-4 max-sm:pt-3 max-sm:pb-2.5">
      <div className="grid min-w-0 gap-1">
        <h2 id={id} className="titre-carte">
          {titre}
        </h2>
        {children}
      </div>
      {lien ? (
        <Link
          href={lien.href}
          className="cible-tactile texte-meta relative z-[1] inline-flex items-center gap-1 rounded-sm text-ink-2 transition-colors hover:text-ink"
        >
          {lien.libelle}
          <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

// Les cartes du haut en deux colonnes. « Suivi des accès » passe sous « Ce qui vous attend » quand celle-ci est courte et qu'un
// live occupe la droite : les deux colonnes finissent à peu près à la même hauteur. Au téléphone, l'ordre ne change pas.
async function Tete({ lives }: { lives: boolean }) {
  await exigerAdmin();
  await connection();
  const [t, prochain, creneau] = await Promise.all([lireSuivi(), lives ? lireLive() : null, prochainCreneau()]);
  const comptes = [t.feuilles, t.conventions, t.factures, t.questions, t.livrables, t.automatisations].map((x) => x.nombre);
  const taches = [...comptes, t.reclamations, t.sujets].filter((n) => n > 0).length;
  const live = lives ? (
    <Suspense fallback={<SqueletteCarte titre="Prochain live" lignes={2} />}>
      <BlocLive />
    </Suspense>
  ) : null;
  // Une seule couverture, la plus pressée : un live ou un créneau où personne ne peut entrer, une feuille dont la
  // signature se ferme, puis la session en cours ou à venir
  const { premiere } = t.feuilles;
  const vedette =
    prochain && liveSansLien(prochain) ? null : premiere && !(creneau?.enCours && creneau.sansLien) ? (
      <VedetteFeuille feuille={premiere} href={t.feuilles.href} />
    ) : creneau ? (
      <Vedette creneau={creneau} />
    ) : null;
  if (lives && taches <= 2)
    return (
      <>
        {vedette}
        <div className={PILE}>
          <BlocATraiter />
          <BlocAcces />
        </div>
        {live}
      </>
    );
  return (
    <>
      {vedette}
      <BlocATraiter />
      <div className={cn(PILE, "@max-[840px]:contents")}>
        <BlocAcces />
        {live}
      </div>
    </>
  );
}

// Le créneau en cours ou le prochain : quand, quelle session, et le bouton qui y mène
function Vedette({ creneau: c }: { creneau: CreneauVedette }) {
  const maintenant = new Date();
  const jour = JOUR_LIVE.format(c.debut);
  const demain = JOUR_LIVE.format(new Date(maintenant.getTime() + 86_400_000));
  const quand = jour === JOUR_LIVE.format(maintenant) ? "Aujourd’hui" : jour === demain ? "Demain" : majuscule(dateInsecable(jour));
  const heures = `${HEURE.format(c.debut)} à ${HEURE.format(c.fin)}`;
  return (
    <Scene reliure coins="panneau" className="@min-[840px]:col-span-2">
      <section aria-labelledby="titre-vedette" className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-carte py-4">
        <div className="grid min-w-0 flex-[1_1_16rem] gap-1">
          {c.enCours ? (
            <Etat ton="direct" className="texte-meta text-on-canvas-2">{`En cours jusqu’à ${HEURE.format(c.fin)}`}</Etat>
          ) : (
            <p className="texte-meta text-on-canvas-2">{`${quand}, ${heures}`}</p>
          )}
          <h2 id="titre-vedette" className="titre-section text-pretty text-on-canvas">
            {c.intitule ?? c.session}
          </h2>
          <p className="texte-meta text-on-canvas-2">
            {c.sansLien
              ? "Sans lien de réunion, personne ne pourra entrer"
              : `${c.intitule ? c.session : c.formation}${INSECABLE}· ${formaterNombre(c.stagiaires)} ${c.stagiaires > 1 ? "stagiaires" : "stagiaire"}`}
          </p>
        </div>
        <Link href={`/admin/sessions/${c.sessionId}`} className={boutonScene({ variant: "jaune" })}>
          {c.sansLien ? "Ajouter le lien" : "Ouvrir la session"}
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </section>
    </Scene>
  );
}

// Un créneau est fini, son formateur n'a pas signé et la feuille se ferme bientôt : passé l'heure, elle reste incomplète
function VedetteFeuille({ feuille: f, href }: { feuille: FeuilleASigner; href: string }) {
  const jour = JOUR_COURT.format(f.ferme);
  const limite = `${jour === JOUR_COURT.format(new Date()) ? "" : `le ${dateInsecable(jour)} `}à ${HEURE.format(f.ferme)}`;
  return (
    <Scene reliure coins="panneau" className="@min-[840px]:col-span-2">
      <section aria-labelledby="titre-vedette" className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-carte py-4">
        <div className="grid min-w-0 flex-[1_1_16rem] gap-1">
          <p className="texte-meta text-on-canvas-2">{`La signature se ferme ${limite}`}</p>
          <h2 id="titre-vedette" className="titre-section text-pretty text-on-canvas">
            Il manque la signature du formateur
          </h2>
          <p className="texte-meta text-on-canvas-2">{`${f.intitule ?? momentDuJour(HEURE.format(f.debut), HEURE.format(f.fin))}${INSECABLE}· ${f.session}`}</p>
        </div>
        <Link href={href} className={boutonScene({ variant: "jaune" })}>
          Ouvrir la feuille
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </section>
    </Scene>
  );
}

// ---------- Ce qui vous attend (la pastille « À traiter » du menu ne compte que questions, livrables et sujets) ----------

type Tache = { cle: string; Icone: LucideIcon; libelle: string; nombre: number; detail?: string; href: string };

// Les deux cartes partagent une seule lecture pendant le rendu de la requête.
const lireSuivi = cache(async () => {
  await exigerAdmin();
  await connection();
  return aTraiter();
});

async function BlocATraiter() {
  const t = await lireSuivi();
  const maintenant = new Date();
  const s = (n: number, mot: string, motPluriel = `${mot}s`) => (n > 1 ? motPluriel : mot);
  // Du plus urgent (une signature se ferme, quelqu'un attend une réponse) au plus rare ; seules les lignes qui comptent
  // quelque chose s'affichent.
  const taches: Tache[] = [
    {
      cle: "feuilles",
      Icone: Signature,
      libelle: `${s(t.feuilles.nombre, "Feuille")} à faire signer`,
      nombre: t.feuilles.nombre,
      detail: t.feuilles.premiere ? t.feuilles.premiere.session : undefined,
      href: t.feuilles.href,
    },
    {
      cle: "conventions",
      Icone: FilePen,
      libelle: `${s(t.conventions.nombre, "Convention")} à contresigner`,
      nombre: t.conventions.nombre,
      detail: t.conventions.depuis
        ? `${s(t.conventions.nombre, "Signée par le client", "La plus ancienne signée")} ${ilYa(t.conventions.depuis, maintenant)}`
        : undefined,
      href: t.conventions.href,
    },
    {
      cle: "questions",
      Icone: MessageSquare,
      libelle: `${s(t.questions.nombre, "Question")} sans réponse`,
      nombre: t.questions.nombre,
      detail: t.questions.depuis ? `La plus ancienne ${ilYa(t.questions.depuis, maintenant)}` : undefined,
      href: "/admin/commentaires",
    },
    {
      cle: "livrables",
      Icone: Wrench,
      libelle: `${s(t.livrables.nombre, "Livrable")} à corriger`,
      nombre: t.livrables.nombre,
      detail: t.livrables.depuis ? `Le plus ancien ${ilYa(t.livrables.depuis, maintenant)}` : undefined,
      href: "/admin/ateliers",
    },
    {
      cle: "factures",
      Icone: ReceiptText,
      libelle: `${s(t.factures.nombre, "Facture")} à préparer`,
      nombre: t.factures.nombre,
      detail: s(t.factures.sessions, "Session terminée", `${formaterNombre(t.factures.sessions)} sessions terminées`),
      href: t.factures.href,
    },
    {
      cle: "reclamations",
      Icone: MessageSquareWarning,
      libelle: `${s(t.reclamations, "Réclamation")} à traiter`,
      nombre: t.reclamations,
      href: "/admin/reclamations",
    },
    {
      cle: "automatisations",
      Icone: Workflow,
      libelle: `${s(t.automatisations.nombre, "Automatisation")} en échec`,
      nombre: t.automatisations.nombre,
      detail: `${formaterNombre(t.automatisations.membres)} ${s(t.automatisations.membres, "membre")} ${s(t.automatisations.membres, "abandonné")} ces 30${INSECABLE}derniers jours`,
      href: "/admin/automatisations",
    },
    {
      cle: "sujets",
      Icone: Lightbulb,
      libelle: `${s(t.sujets, "Sujet")} de vidéo ${s(t.sujets, "proposé")}`,
      nombre: t.sujets,
      href: "/admin/sujets",
    },
  ].filter((x) => x.nombre > 0);

  return (
    <Card variant="cadre" role="region" aria-labelledby="titre-a-traiter" className={CARTE}>
      <EnteteCarte id="titre-a-traiter" titre="Ce qui vous attend" />
      {taches.length ? (
        <ul className="grid">
          {taches.map(({ cle, Icone, libelle, nombre, detail, href }) => (
            <li key={cle} className={cn(LIGNE, "min-h-12 gap-2.5 @min-[840px]:min-h-[78px]")}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2">
                <Icone className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <Link href={href} className={cn("min-w-0 text-sm font-medium text-ink", LIEN_ETENDU)}>
                  {libelle}
                </Link>
                {detail ? <p className="texte-meta text-ink-3">{detail}</p> : null}
              </div>
              <span className="donnee min-w-7 rounded-md bg-marque-voile px-2 py-1 text-center text-sm font-semibold text-marque-texte">
                {formaterNombre(nombre)}
              </span>
              <ChevronRight className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-t border-line">
          <EtatVide Icone={CircleCheck} titre="Aucune demande en attente" className="py-8">
            Questions et livrables sont à jour
          </EtatVide>
        </div>
      )}
    </Card>
  );
}

// Suivre les accès ne requiert pas forcément une intervention. Chaque compteur ouvre sa liste filtrée.
async function BlocAcces() {
  const { aRelancer, expirentBientot } = await lireSuivi();
  const suivis = [
    { filtre: "invitations", nombre: aRelancer, libelle: "À relancer", detail: "Jamais connectés", Icone: MailWarning },
    { filtre: "bientot", nombre: expirentBientot, libelle: "Fin d’accès", detail: "Sous 30 jours", Icone: CalendarClock },
  ] as const;
  return (
    <Card variant="cadre" role="region" aria-labelledby="titre-acces" className={CARTE}>
      <EnteteCarte id="titre-acces" titre="Suivi des accès" lien={{ href: adresseEleves({}), libelle: "Élèves" }} />
      <ul className="grid grid-cols-2 divide-x divide-line border-t border-line">
        {suivis.map(({ filtre, nombre, libelle, detail, Icone }) => (
          <li key={filtre}>
            <Link
              href={adresseEleves({ filtre })}
              className="anneau-dedans group grid h-full content-start gap-1 py-3 pr-3 pl-carte max-sm:gap-0.5 max-sm:py-2 hover:bg-hover @min-[560px]:pr-carte"
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icone className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                {libelle}
              </span>
              <span className="flex items-center justify-between">
                <span className="chiffre-cle">{formaterNombre(nombre)}</span>
                <ChevronRight className="size-4 text-ink-3 group-hover:text-accent-text" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="texte-meta text-ink-3">{detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------- Prochain live ----------

const lireLive = cache(async () => {
  await exigerAdmin();
  await connection();
  return prochainLive();
});
const liveSansLien = (live: ProchainLive) => live.enDirect && !live.lienMeet;

async function BlocLive() {
  const live = await lireLive();
  const maintenant = new Date();
  if (live && liveSansLien(live)) return <LiveSansLien live={live} />;
  return (
    <Card variant="cadre" role="region" aria-labelledby="titre-live" className={CARTE}>
      <EnteteCarte id="titre-live" titre={live?.enDirect ? "En direct" : "Prochain live"} lien={{ href: "/admin/evenements", libelle: "Lives" }} />
      {live ? (
        <ContenuLive live={live} maintenant={maintenant} />
      ) : (
        <div className="border-t border-line">
          <EtatVide Icone={Radio} titre="Aucun live prévu" className="py-8">
            Programmez-le depuis la page Lives
          </EtatVide>
        </div>
      )}
    </Card>
  );
}

// Un live a commencé et personne ne peut le rejoindre : rien n'est plus urgent sur cet écran, il prend la couverture
function LiveSansLien({ live }: { live: ProchainLive }) {
  return (
    // En une colonne, il passe avant les autres cartes
    <Scene reliure coins="panneau" className="@max-[840px]:order-first">
      <section aria-labelledby="titre-live" className="grid justify-items-start gap-3 px-carte py-4">
        <div className="grid gap-1">
          <Etat ton="direct" className="texte-meta text-on-canvas-2">{`En direct jusqu’à ${HEURE.format(live.fin)}`}</Etat>
          <h2 id="titre-live" className="titre-section text-pretty text-on-canvas">
            {live.titre}
          </h2>
          <p className="texte-meta text-on-canvas-2">Sans lien de visio, personne ne peut entrer</p>
        </div>
        <Link href="/admin/evenements" className={boutonScene({ variant: "jaune" })}>
          Ajouter le lien
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </section>
    </Scene>
  );
}

function ContenuLive({ live, maintenant }: { live: ProchainLive; maintenant: Date }) {
  const jour = JOUR_LIVE.format(live.debut);
  const memeJour = jour === JOUR_LIVE.format(maintenant);
  return (
    <div className="grid gap-3 border-t border-line px-carte py-4 max-sm:py-3">
      <div className="grid gap-1">
        <p className="text-[0.9375rem] font-semibold text-pretty text-ink">{live.titre}</p>
        <p className="texte-meta text-ink-2">
          {live.enDirect ? (
            <Etat ton="direct">{`Jusqu’à ${HEURE.format(live.fin)}`}</Etat>
          ) : (
            <>
              {memeJour ? "Aujourd’hui" : majuscule(dateInsecable(jour))} à <span className="donnee">{HEURE.format(live.debut)}</span>
            </>
          )}
        </p>
      </div>
      <dl className="grid gap-2 text-sm">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <dt className="text-ink-3">Public</dt>
          <dd className="min-w-0">{live.tags.length ? <GroupeTags tags={live.tags} /> : <span className="text-ink-2">Accès aux lives</span>}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-3">Rappels demandés</dt>
          <dd className="donnee text-ink-2">{formaterNombre(live.rappels)}</dd>
        </div>
        {!live.lienMeet ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-3">Lien de la visio</dt>
            <dd>
              <Etat ton="attention">À ajouter</Etat>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

// ---------- La semaine ----------

async function BlocSemaine() {
  await exigerAdmin();
  await connection();
  const kpis = await indicateurs();
  // Mêmes tuiles que la page Statistiques ; la base de comparaison est dite une fois, au-dessus.
  return (
    <section aria-labelledby="titre-semaine" className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="titre-semaine" className="texte-meta text-ink-3">
          7 derniers jours, comparés aux 7{INSECABLE}jours d’avant
        </h2>
        <Link
          href="/admin/statistiques"
          className="cible-tactile texte-meta relative inline-flex flex-none items-center gap-1 rounded-sm text-ink-2 transition-colors hover:text-ink"
        >
          Statistiques
          <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
      <Card className={GRILLE_INDICATEURS}>
        {kpis.map((k) => (
          <Tuile key={k.cle} k={k} />
        ))}
      </Card>
    </section>
  );
}

// ---------- Offres en vente ----------

async function BlocOffres() {
  await exigerAdmin();
  await connection();
  const maintenant = new Date();
  const offres = await offresEnVente(maintenant);
  if (!offres.length) return null;
  const venteDisponible = clientStripe() !== null || creemActif();
  return (
    <Card variant="cadre" role="region" aria-labelledby="titre-offres" className={CARTE}>
      <EnteteCarte id="titre-offres" titre="Offres en vente" lien={{ href: "/admin/offres", libelle: "Offres" }} />
      <ul className="grid">
        {offres.slice(0, 5).map((o) => (
          <LigneOffre key={o.id} offre={o} venteDisponible={venteDisponible} />
        ))}
      </ul>
    </Card>
  );
}

function LigneOffre({ offre, venteDisponible }: { offre: OffreEnVente; venteDisponible: boolean }) {
  const { ventes } = offre;
  // L'état de la vente en un point et un mot, comme la liste des offres : complet, inscriptions closes, lien éteint chez
  // le prestataire, vitrine pas publiée, sinon ouvert (avec la date de fin s'il y en a une).
  const etat = !ventes.ouvertes ? (
    <Etat ton="neutre">{ventes.raison === "complet" ? "Complet" : "Inscriptions closes"}</Etat>
  ) : !venteDisponible ? (
    <Etat ton="attention">Paiement non relié</Etat>
  ) : offre.eteintes ? (
    <Etat ton="attention">Lien éteint</Etat>
  ) : !offre.publiee ? (
    <Etat ton="creux">Vitrine non publiée</Etat>
  ) : (
    <span className="flex flex-wrap items-center gap-x-2">
      <Etat ton="succes">Ouvert</Etat>
      {/* La date passe sous le mot quand la ligne est étroite (téléphone) */}
      {ventes.fin ? <span className="texte-meta text-ink-3">{`jusqu’au ${dateInsecable(JOUR_COURT.format(ventes.fin))}`}</span> : null}
    </span>
  );
  const jauge = ventes.placesMax ? Math.min(100, Math.round((ventes.inscrits / ventes.placesMax) * 100)) : null;
  return (
    <li className={LIGNE}>
      <div className="grid min-w-0 flex-1 gap-1">
        <Link href={`/admin/offres/${offre.id}`} className={cn("min-w-0 truncate text-sm font-medium text-ink", LIEN_ETENDU)}>
          {offre.nom}
        </Link>
        {etat}
      </div>
      {/* Inscrits, sur les places quand elles sont comptées, avec la jauge de ce qui est pris */}
      <div className="grid flex-none justify-items-end gap-1.5">
        <p className="texte-meta whitespace-nowrap text-ink-3">
          <span className="donnee text-ink-2">{formaterNombre(ventes.inscrits)}</span>
          {ventes.placesMax ? (
            <>
              {" "}
              sur <span className="donnee text-ink-2">{formaterNombre(ventes.placesMax)}</span> places
            </>
          ) : (
            ` ${ventes.inscrits > 1 ? "inscrits" : "inscrit"}`
          )}
        </p>
        {jauge !== null ? (
          <Meter value={jauge} aria-hidden="true" className="w-24">
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
        ) : null}
      </div>
      <ChevronRight className="size-4 flex-none self-center text-ink-3" strokeWidth={1.75} aria-hidden="true" />
    </li>
  );
}

// ---------- Derniers inscrits ----------

async function BlocInscrits() {
  await exigerAdmin();
  await connection();
  const maintenant = new Date();
  const arrivees = await derniersInscrits(4);
  return (
    <Card variant="cadre" role="region" aria-labelledby="titre-inscrits" className={CARTE}>
      <EnteteCarte id="titre-inscrits" titre="Derniers inscrits" lien={{ href: "/admin/eleves", libelle: "Élèves" }} />
      {arrivees.length ? (
        <ul className="grid">
          {arrivees.map((a) => (
            <LigneArrivee key={a.cle} arrivee={a} maintenant={maintenant} />
          ))}
        </ul>
      ) : (
        <div className="border-t border-line">
          <EtatVide Icone={UserPlus} titre="Personne pour l’instant" className="py-8">
            Les achats et les invitations arrivent ici
          </EtatVide>
        </div>
      )}
    </Card>
  );
}

function LigneArrivee({ arrivee, maintenant }: { arrivee: Arrivee; maintenant: Date }) {
  // Ce qui l'a fait entrer : l'offre achetée, sinon les groupes d'accès donnés
  const quoi = arrivee.offre ?? arrivee.tags.map((t) => t.nom).join(", ");
  return (
    <li className={LIGNE}>
      <Avatar aria-hidden="true" className="size-[30px]">
        <AvatarFallback className={cn("text-[0.71875rem]", teinteAvatar(arrivee.eleve.nom))}>{initiales(arrivee.eleve.nom)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <Link href={`/admin/eleves/${arrivee.eleve.id}`} className={cn("min-w-0 truncate text-sm font-medium text-ink", LIEN_ETENDU)}>
          {arrivee.eleve.nom}
        </Link>
        <p className="texte-meta min-w-0 truncate text-ink-3">{arrivee.origine === "ACHAT" ? `A acheté ${quoi}` : quoi}</p>
      </div>
      <span className="texte-meta whitespace-nowrap text-ink-3">{ilYa(arrivee.le, maintenant)}</span>
    </li>
  );
}

// ---------- Squelettes ----------

function SqueletteCarte({ titre, lignes }: { titre: string; lignes: number }) {
  return (
    <Card variant="cadre" className={CARTE} aria-busy="true">
      <div className="px-carte pt-5 pb-4 max-sm:pt-3 max-sm:pb-2.5">
        <p className="titre-carte">{titre}</p>
      </div>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-line px-carte py-3">
          <Skeleton className="size-4 rounded-sm" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-3.5 w-44 max-w-full" />
            <Skeleton className="h-3 w-28 max-w-full" />
          </div>
        </div>
      ))}
    </Card>
  );
}

function SqueletteTete({ lives }: { lives: boolean }) {
  return (
    <>
      <SqueletteCarte titre="Ce qui vous attend" lignes={4} />
      <div className={PILE}>
        <SqueletteCarte titre="Suivi des accès" lignes={1} />
        {lives ? <SqueletteCarte titre="Prochain live" lignes={2} /> : null}
      </div>
    </>
  );
}

function SqueletteSemaine() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de l’activité…
      </p>
      <Skeleton className="h-3.5 w-64 max-w-full" />
      <Card className={GRILLE_INDICATEURS} aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-2 fond-matiere p-4 @min-[600px]:p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-2 h-8 w-16" />
            <Skeleton className="h-3 w-10" />
            <Skeleton className="mt-2 h-3 w-36" />
          </div>
        ))}
      </Card>
    </>
  );
}
