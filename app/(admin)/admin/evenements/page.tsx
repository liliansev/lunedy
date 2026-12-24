import { Bell, CalendarDays, ChevronDown, ChevronUp, Clock, MonitorPlay, TriangleAlert, Users, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import { ActionsEvenement, BoutonAjouterLien, BoutonAjouterRediffusion, BoutonNouvelEvenement } from "@/components/admin/evenements";
import { ControleSegmente } from "@/components/controle-segmente";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { bientot, horaire, jourComplet } from "@/components/evenements/dates";
import { TuileDate } from "@/components/evenements/tuile-date";
import { EtatVide } from "@/components/etat-vide";
import { Tag } from "@/components/tag";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { tagsAcces } from "@/lib/eleves";
import { LIEN_AVANT_MS, leconsVideo, listeEvenementsAdmin, PASSES_RECENTS, plateformeVisio } from "@/lib/evenements";
import { partiesParis } from "@/lib/heure-paris";
import { exigerAdmin } from "@/lib/session";
import { premier } from "@/lib/validations/eleves";
import { marquerArchives } from "@/lib/tags";
import { FINE, INSECABLE, formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Dans l'admin comme chez l'élève, les lives s'appellent « Lives » ; l'adresse reste /admin/evenements.
export const metadata: Metadata = { title: "Lives" };

// Un live sans lien de visio devient une alerte dans les 24 h qui précèdent son début.
const ALERTE_LIEN_MS = 24 * 3_600_000;

export default function PageEvenementsAdmin({ searchParams }: PageProps<"/admin/evenements">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Evenements searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Evenements({ searchParams }: Pick<PageProps<"/admin/evenements">, "searchParams">) {
  await exigerAdmin();
  // L'état (en direct, passé, alerte) dépend de l'heure de la requête.
  await connection();
  const recherche = await searchParams;
  // `?passes=tous` : tous les lives passés ; sinon les PASSES_RECENTS derniers, puis un lien.
  const tousLesPasses = premier(recherche.passes) === "tous";
  const [{ aVenir, passes, totalPasses }, tags, lecons] = await Promise.all([
    listeEvenementsAdmin({ tousLesPasses }),
    tagsAcces().then(marquerArchives),
    leconsVideo(),
  ]);
  const maintenant = new Date();
  // `?nouveau=<clé>` (« Ajouter un live » de la page d'un groupe d'accès) : « Nouveau live » s'ouvre avec ce groupe déjà
  // choisi. Une clé inconnue est ignorée.
  const demande = Array.isArray(recherche.nouveau) ? recherche.nouveau[0] : recherche.nouveau;
  const tagNouveau = demande && tags.some((t) => t.cle === demande) ? demande : null;
  // Proposé par défaut : dans une semaine
  const jourParDefaut = partiesParis(new Date(maintenant.getTime() + 7 * 86_400_000)).jour;

  // Ligne d'un live (même grammaire que la liste de l'élève : tuile date, état, tags, titre, heure en mono, méta).
  const ligne = (e: (typeof aVenir)[number], passe: boolean) => {
    const debut = partiesParis(e.debut);
    const direct = e.debut <= maintenant && e.fin >= maintenant;
    // Lien ouvert aux élèves (15 min avant) ou live en cours, sans lien : ils ne peuvent pas rejoindre.
    const bloque = !passe && !e.lienMeet && e.debut.getTime() - LIEN_AVANT_MS <= maintenant.getTime();
    const bientotSansLien = !passe && !e.lienMeet && !bloque && e.debut.getTime() - maintenant.getTime() <= ALERTE_LIEN_MS;
    const plateforme = plateformeVisio(e.lienMeet);
    const valeurs = {
      titre: e.titre,
      description: e.description ?? "",
      jour: debut.jour,
      debut: debut.heure,
      fin: partiesParis(e.fin).heure,
      lienMeet: e.lienMeet ?? "",
      salles: e.salles,
      tags: e.tags.map((t) => t.cle),
      rediffusionLeconId: e.rediffusionLeconId ?? "",
    };
    return (
      <li
        key={e.id}
        className={cn(
          "grid grid-cols-[60px_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 border-t border-line px-ligne py-4 first:border-t-0 sm:gap-x-5",
          direct && "bg-[color-mix(in_srgb,var(--live-soft)_55%,var(--surface))]",
          passe && "text-ink-2",
        )}
      >
        <TuileDate date={e.debut} direct={direct} passe={passe} />
        {/* `grid-cols-1` : la colonne implicite d'une grille prend la largeur d'un texte qui ne passe pas à la ligne (le
            titre tronqué de la rediffusion) et poussait le titre et la ligne hors de la carte au téléphone. */}
        <div className="grid min-w-0 grid-cols-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Un live passé ne redit pas « Passé » : son segment le dit déjà. */}
            {direct ? <BadgeDirect /> : passe ? null : <span className="surtitre">{bientot(e.debut, maintenant)}</span>}
            {e.tags.length ? (
              e.tags.map((t) => <Tag key={t.cle} nom={t.nom} couleur={t.couleur} />)
            ) : (
              <Badge variant="neutre">
                <Users strokeWidth={1.75} aria-hidden="true" />
                Accès aux lives
              </Badge>
            )}
          </div>
          <h2 className={cn("titre-carte", passe ? "text-ink-2" : "text-ink")}>{typographie(e.titre)}</h2>
          <div className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{jourComplet(e.debut)}, </span>
              <span className="donnee font-semibold text-ink">{horaire(e.debut, e.fin)}</span>
            </span>
            {/* Un live passé sans lien n'a plus rien à régler : la ligne ne le répète pas. */}
            {e.lienMeet || !passe ? (
              <span className="inline-flex items-center gap-1.5">
                <Video className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                {e.lienMeet ? (plateforme ?? "Lien de visio renseigné") : "Lien de visio à ajouter"}
                {e.lienMeet && e.salles.length ? `, ${e.salles.length + 1}${INSECABLE}salles` : null}
              </span>
            ) : null}
            {/* La rediffusion n'existe qu'après le live : avant, la ligne ne dit rien ; après, sans rediffusion, le bouton
                « Ajouter la rediffusion » prend sa place, sous la ligne. */}
            {e.rediffusion ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MonitorPlay className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 truncate">
                  Rediffusion{FINE}: {typographie(e.rediffusion.titre)}
                </span>
              </span>
            ) : null}
            {e._count.rappels ? (
              <Badge variant="neutre">
                <Bell strokeWidth={1.75} aria-hidden="true" />
                <span className="font-mono tabular-nums">{e._count.rappels}</span>
                {e._count.rappels > 1 ? "rappels demandés" : "rappel demandé"}
              </Badge>
            ) : null}
          </div>
          {bloque || bientotSansLien ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="texte-meta inline-flex items-center gap-1.5 font-medium text-warn-text">
                <TriangleAlert className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
                {bloque ? `Aucun lien de visio${FINE}: les élèves ne peuvent pas rejoindre.` : "Lien de visio à ajouter avant le début."}
              </p>
              <BoutonAjouterLien
                id={e.id}
                tags={tags}
                lecons={lecons}
                valeurs={valeurs}
                rappels={e._count.rappels}
                rappelsEnAttente={e.rappelsEnAttente}
                passe={passe}
              />
            </div>
          ) : null}
          {passe && !e.rediffusion ? (
            <div className="mt-0.5">
              <BoutonAjouterRediffusion
                id={e.id}
                tags={tags}
                lecons={lecons}
                valeurs={valeurs}
                rappels={e._count.rappels}
                rappelsEnAttente={e.rappelsEnAttente}
                passe={passe}
              />
            </div>
          ) : null}
        </div>
        <ActionsEvenement
          id={e.id}
          titre={typographie(e.titre)}
          tags={tags}
          lecons={lecons}
          valeurs={valeurs}
          rappels={e._count.rappels}
          rappelsEnAttente={e.rappelsEnAttente}
          passe={passe}
          lienManquant={!passe && !e.lienMeet}
        />
      </li>
    );
  };

  const vide = !aVenir.length && !totalPasses;
  // `?vue=passes` : les lives passés ; sinon ceux à venir. Un seul motif pour « à venir / passé » dans l'admin et chez
  // l'élève (le segment, ses compteurs à la place d'un total sous le titre), décision du 2026-11-13.
  const vue = premier(recherche.vue) === "passes" ? "passes" : "a-venir";
  const lignes = vue === "passes" ? passes : aVenir;
  return (
    <>
      <EntetePage
        titre="Lives"
        action={vide ? null : <BoutonNouvelEvenement entete tags={tags} lecons={lecons} jourParDefaut={jourParDefaut} tagInitial={tagNouveau} />}
        filtres={
          vide ? undefined : (
            <ControleSegmente
              etiquette="Lives à afficher"
              actif={vue}
              elements={[
                { valeur: "a-venir", libelle: "À venir", compteur: formaterNombre(aVenir.length), href: "/admin/evenements" },
                { valeur: "passes", libelle: "Passés", compteur: formaterNombre(totalPasses), href: "/admin/evenements?vue=passes" },
              ]}
            />
          )
        }
      />

      {vide ? (
        <div className={cn(cardVariants(), "dark:border-line-strong")}>
          {/* Le bouton dit l'action : pas de phrase qui la répète. */}
          <EtatVide
            Icone={CalendarDays}
            titre="Aucun live publié"
            action={<BoutonNouvelEvenement tags={tags} lecons={lecons} jourParDefaut={jourParDefaut} tagInitial={tagNouveau} />}
          >
            {null}
          </EtatVide>
        </div>
      ) : lignes.length ? (
        <section
          id="evenements-liste"
          aria-label={vue === "passes" ? "Lives passés" : "Lives à venir"}
          className="grid scroll-mt-20 gap-3 min-[880px]:scroll-mt-6"
        >
          <ol className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>{lignes.map((e) => ligne(e, vue === "passes"))}</ol>
          {/* Les PASSES_RECENTS derniers, puis « Voir tous les lives passés » : la liste ne s'allonge pas sans fin. */}
          {vue === "passes" && totalPasses > PASSES_RECENTS ? (
            tousLesPasses ? (
              <Link href="/admin/evenements?vue=passes#evenements-liste" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}>
                <ChevronUp strokeWidth={1.75} aria-hidden="true" />
                Ne montrer que les {PASSES_RECENTS} derniers
              </Link>
            ) : (
              <Link href="/admin/evenements?vue=passes&passes=tous" scroll={false} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}>
                <ChevronDown strokeWidth={1.75} aria-hidden="true" />
                Voir tous les lives passés
              </Link>
            )
          ) : null}
        </section>
      ) : (
        // Même conteneur que la liste : la page ne change pas de forme d'un segment à l'autre.
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          <EtatVide Icone={CalendarDays} titre={vue === "passes" ? "Aucun live passé" : "Aucun live à venir"} className="py-8">
            {null}
          </EtatVide>
        </div>
      )}
    </>
  );
}

// Squelette aux formes de la liste : carte cadre (18 px, filet seul) et tuile date aux mesures de TuileDate.
function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des lives…
      </p>
      <div className="grid gap-5" aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-40 @max-[560px]:size-11" />
        </div>
        <Skeleton className="-mb-1.5 h-[38px] w-52 max-w-full rounded-controle" />
      </div>
      <div className="grid gap-3" aria-busy="true">
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[60px_minmax(0,1fr)] gap-x-5 border-t border-line px-ligne py-4 first:border-t-0">
              <Skeleton className="h-[71px] w-[60px] rounded-lg" />
              <div className="grid content-start gap-2">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-4 w-80 max-w-full" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
