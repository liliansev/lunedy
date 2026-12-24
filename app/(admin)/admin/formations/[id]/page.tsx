import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EnteteFormation } from "@/components/admin/constructeur/entete-formation";
import { SuiviEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { ListeModules } from "@/components/admin/constructeur/liste-modules";
import type { ModuleConstruit } from "@/components/admin/constructeur/module-constructeur";
import { ReglagesFormation } from "@/components/admin/constructeur/reglages-formation";
import { FicheFormationQualiopi } from "@/components/admin/qualiopi/fiche/fiche-formation";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { contenuManquantCourt, detailLecon, elevesAvecAcces, formationConstructeur } from "@/lib/constructeur";
import { prisma } from "@/lib/db";
import { tagsAcces } from "@/lib/eleves";
import { fonctionActive } from "@/lib/fonctions";
import { exigerAdmin } from "@/lib/session";
import { premier } from "@/lib/validations/eleves";
import { chapitresDe } from "@/lib/validations/chapitres";
import { lireFiche } from "@/lib/validations/qualiopi";
import { cn } from "@/lib/utils";

// Au-delà, les modules arrivent repliés : la formation se lit d'abord par ses bandes de module.
const LECONS_DEPLIEES = 40;

// Titre de l'onglet : le nom de la formation (« Make · Constructeur »). Formation inconnue : la page introuvable dédiée.
export async function generateMetadata({ params }: PageProps<"/admin/formations/[id]">): Promise<Metadata> {
  const { id } = await params;
  await exigerAdmin();
  const formation = await prisma.formation.findUnique({ where: { id }, select: { titre: true } });
  if (!formation) notFound();
  return { title: `${formation.titre} · Constructeur` };
}

// Programme (modules et leçons) : un bloc par module (2026-12-06, ListeModules), sans carte englobante. Le résumé se pose
// plus près des onglets que le reste de la page.
const PROGRAMME = "grid gap-3 -mt-1";
// Un bloc de module : cadre à coins de 10 px, filet seul, appuyé en sombre (ModuleConstructeur).
const BLOC = cn(cardVariants({ variant: "cadre" }), "gap-0 dark:border-line-strong");

export default function PageConstructeur({ params, searchParams }: PageProps<"/admin/formations/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 pt-0 pb-contenu sm:px-5 min-[880px]:pt-2">
      <Suspense fallback={<SqueletteConstructeur />}>
        <Constructeur params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Constructeur({ params, searchParams }: Pick<PageProps<"/admin/formations/[id]">, "params" | "searchParams">) {
  await exigerAdmin();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const onglet = premier(recherche.onglet) === "reglages" ? "reglages" : "contenu";
  // Messages de fin (formation et modules) lus à part : formationConstructeur ne les sélectionne pas.
  const [formation, tags, messagesFin, eleves, qualiopi] = await Promise.all([
    formationConstructeur(id),
    tagsAcces(),
    prisma.formation.findUnique({ where: { id }, select: { messageFin: true, fiche: true, modules: { select: { id: true, messageFin: true } } } }),
    elevesAvecAcces(id),
    fonctionActive("qualiopi"),
  ]);
  if (!formation) notFound();
  const messageFinModule = new Map(messagesFin?.modules.map((m) => [m.id, m.messageFin]));

  const modules: ModuleConstruit[] = formation.modules.map((m) => ({
    id: m.id,
    titre: m.titre,
    ouverture: { jours: m.ouvertureJours, le: m.ouvertureLe },
    optionnel: m.optionnel,
    messageFin: messageFinModule.get(m.id) ?? null,
    lecons: m.lecons.map((l) => ({
      id: l.id,
      slug: l.slug,
      titre: l.titre,
      type: l.type,
      statut: l.statut,
      dureeSecondes: l.dureeSecondes,
      videoCle: l.videoCle,
      vimeoId: l.vimeoId,
      aFaire: contenuManquantCourt(l),
      suivie: Object.values(l._count).some((n) => n > 0),
      // Chapitres de la vidéo (puce « N chapitres » de la ligne, panneau de la leçon) ; rien pour les autres types
      chapitres: l.type === "VIDEO" ? chapitresDe(l.donnees) : null,
      ...detailLecon(l),
    })),
  }));
  // Modules dépliés à l'arrivée : tous pour une petite formation ; sinon celui d'où l'on revient (?module=…, lien
  // de retour de l'éditeur de leçon), ou le premier.
  const total = modules.reduce((n, m) => n + m.lecons.length, 0);
  const retour = premier(recherche.module);
  const ouverts = total <= LECONS_DEPLIEES ? modules.map((m) => m.id) : modules.some((m) => m.id === retour) ? [retour!] : modules.slice(0, 1).map((m) => m.id);
  const ONGLETS = [
    { cle: "contenu", libelle: "Contenu", href: `/admin/formations/${id}` },
    { cle: "reglages", libelle: "Réglages", href: `/admin/formations/${id}?onglet=reglages` },
  ] as const;

  const couverture = formation.modules.map((m) => ({ titre: m.titre, publie: m.lecons.some((l) => l.statut === "PUBLIEE") }));
  return (
    <SuiviEnregistrement>
      <EnteteFormation
        eleves={eleves}
        formation={{
          id: formation.id,
          slug: formation.slug,
          titre: formation.titre,
          statut: formation.statut,
          motTitre: formation.motTitre,
          modules: couverture,
        }}
      />
      {/* Onglets en liens (adresse ?onglet=) : le texte du premier s'aligne sur le titre au-dessus. */}
      <nav aria-label="Sections de la formation" className="-mt-2 -ml-2.5 flex gap-1 border-b border-line @max-[560px]:-mx-4 @max-[560px]:px-1.5">
        {ONGLETS.map((o) => (
          <Link
            key={o.cle}
            href={o.href}
            scroll={false}
            aria-current={onglet === o.cle ? "page" : undefined}
            className="anneau-dedans relative inline-flex h-[46px] items-center px-2.5 text-[0.9375rem] text-ink-3 transition-colors hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2.5 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-cta"
          >
            {o.libelle}
          </Link>
        ))}
      </nav>

      {onglet === "reglages" ? (
        <>
          <ReglagesFormation
            key={`${formation.id}:${formation.slug}`}
            tags={tags}
            dejaPubliee={formation.publieeLe !== null}
            publiee={formation.statut === "PUBLIEE"}
            titre={formation.titre}
            modules={couverture}
            messageFin={messagesFin?.messageFin ?? null}
            messagesModules={formation.modules.map((m) => ({
              id: m.id,
              titre: m.titre,
              optionnel: m.optionnel,
              messageFin: messageFinModule.get(m.id) ?? null,
            }))}
            reglages={{
              id: formation.id,
              slug: formation.slug,
              sousTitre: formation.sousTitre ?? "",
              description: formation.description ?? "",
              motTitre: formation.motTitre ?? "",
              surtitre: formation.surtitre ?? "",
              ordreImpose: formation.ordreImpose,
              messageFin: messagesFin?.messageFin ?? "",
              tags: formation.tags.map((t) => t.cle),
            }}
          />
          {/* Pack Qualiopi : fiche publique de la formation (components/admin/qualiopi/fiche), quand Qualiopi est allumé
              dans les réglages (Fonctions) */}
          {qualiopi ? (
            <FicheFormationQualiopi
              key={`fiche:${formation.id}`}
              formationId={formation.id}
              slug={formation.slug}
              publiee={formation.statut === "PUBLIEE"}
              fiche={lireFiche(messagesFin?.fiche)}
            />
          ) : null}
        </>
      ) : (
        <div className={PROGRAMME}>
          <ListeModules
            key={formation.id}
            formationId={formation.id}
            formationSlug={formation.slug}
            modules={modules}
            ouverts={ouverts}
            formationPubliee={formation.statut === "PUBLIEE"}
          />
        </div>
      )}
    </SuiviEnregistrement>
  );
}

function SqueletteConstructeur() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la formation…
      </p>
      <div className="-mx-4 flex h-[52px] items-center justify-between border-b border-line px-4 sm:-mx-5 sm:px-5" aria-hidden="true">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-6 w-48" />
      </div>
      <div className="flex items-center gap-4" aria-busy="true">
        <Skeleton className="hidden aspect-video w-28 flex-none rounded-lg sm:block" />
        <Skeleton className="h-8 w-72 max-w-full" />
      </div>
      <Skeleton className="h-[46px] w-56" />
      <div className={cn(PROGRAMME, "@container")} aria-hidden="true">
        <Skeleton className="h-4 w-44" />
        {[0, 1, 2].map((i) => (
          <div key={i} className={BLOC}>
            {/* Bande du module (ModuleConstructeur) : chevron, numéro, titre, avancement. */}
            <div className="grid grid-cols-[32px_22px_minmax(0,1fr)_auto] items-center gap-x-2 bg-surface-2 px-2 py-2 @min-[600px]:gap-x-2.5">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 w-5" />
              <Skeleton className="h-[18px] w-64 max-w-full" />
              <Skeleton className="h-4 w-28" />
            </div>
            {/* Lignes de leçon denses (GRILLE_LECON de module-constructeur.tsx). */}
            {[0, 1, 2].map((j) => (
              <div
                key={j}
                className="grid min-h-10 grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line px-bloc py-1 @min-[600px]:grid-cols-[16px_20px_16px_minmax(0,1fr)_48px] @min-[600px]:gap-x-2.5"
              >
                <Skeleton className="size-4 rounded-full" />
                <Skeleton className="hidden h-3 w-4 @min-[600px]:block" />
                <Skeleton className="hidden size-4 @min-[600px]:block" />
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-10" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
