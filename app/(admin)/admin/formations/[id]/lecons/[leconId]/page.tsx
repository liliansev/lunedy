import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditeurAtelier } from "@/components/admin/constructeur/editeur-atelier";
import { EditeurChecklist } from "@/components/admin/constructeur/editeur-checklist";
import { EditeurJalon } from "@/components/admin/constructeur/editeur-jalon";
import { ContenuLecon, IntroductionLecon } from "@/components/admin/constructeur/editeur-markdown";
import { EditeurQuiz } from "@/components/admin/constructeur/editeur-quiz";
import { VideoVimeo } from "@/components/admin/constructeur/video-vimeo";
import { ActionsBrouillon, IndicateurEnregistrement, SuiviEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { BarreCollante, LienApercu } from "@/components/admin/constructeur/entete-formation";
import { StatutLecon, TitreLecon, VoisinesLecon } from "@/components/admin/constructeur/entete-lecon";
import { titreNumerote } from "@/components/admin/constructeur/numero";
import { LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft } from "lucide-react";
import { contenuManquantCourt, leconEditeur } from "@/lib/constructeur";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";
import { exigerAdmin } from "@/lib/session";
import { donneesAtelierSchema } from "@/lib/validations/atelier";
import { chapitresDe } from "@/lib/validations/chapitres";
import { donneesChecklistSchema } from "@/lib/validations/checklist";
import { competencesDe } from "@/lib/validations/jalon";
import { donneesQuizSchema } from "@/lib/validations/quiz";
import { FINE } from "@/lib/typographie";

// Titre de l'onglet : le nom de la leçon (« Les webhooks · Leçon »). Leçon inconnue : la page introuvable dédiée.
export async function generateMetadata({ params }: PageProps<"/admin/formations/[id]/lecons/[leconId]">): Promise<Metadata> {
  const { id, leconId } = await params;
  await exigerAdmin();
  const lecon = await prisma.lecon.findFirst({ where: { id: leconId, module: { formationId: id } }, select: { titre: true } });
  if (!lecon) notFound();
  return { title: `${lecon.titre} · Leçon` };
}

export default function PageEditeurLecon({ params }: PageProps<"/admin/formations/[id]/lecons/[leconId]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-6 px-4 pt-0 pb-contenu sm:px-5 min-[880px]:pt-2">
      <Suspense fallback={<SqueletteEditeur />}>
        <Editeur params={params} />
      </Suspense>
    </main>
  );
}

// Titre d'une section de l'éditeur, avec son aide dessous (et pas rejetée au bord droit, à 800 px de son titre) : une
// ligne au téléphone (50 caractères environ), ou rien.
function TitreSection({ id, titre, aide }: { id: string; titre: string; aide: string }) {
  return (
    <div className="grid gap-0.5">
      <h2 id={id} className="titre-carte">
        {titre}
      </h2>
      <p className="texte-meta max-w-texte text-ink-3">{aide}</p>
    </div>
  );
}

async function Editeur({ params }: Pick<PageProps<"/admin/formations/[id]/lecons/[leconId]">, "params">) {
  await exigerAdmin();
  const { id, leconId } = await params;
  const [lecon, plan, bacASable] = await Promise.all([
    leconEditeur(id, leconId),
    // Ordre de la formation, tous modules : leçons précédente et suivante, numéro du module.
    prisma.lecon.findMany({
      where: { module: { formationId: id } },
      orderBy: [{ module: { position: "asc" } }, { module: { createdAt: "asc" } }, { position: "asc" }, { createdAt: "asc" }],
      select: { id: true, titre: true, moduleId: true },
    }),
    fonctionActive("bacASable"),
  ]);
  if (!lecon) notFound();
  const { formation } = lecon.module;
  const aIntroduction = lecon.type === "QUIZ" || lecon.type === "CHECKLIST" || lecon.type === "ATELIER";
  const rang = plan.findIndex((l) => l.id === lecon.id);
  const voisine = (l: (typeof plan)[number] | undefined) => (l ? { href: `/admin/formations/${formation.id}/lecons/${l.id}`, titre: l.titre } : null);
  const numeroModule = [...new Set(plan.map((l) => l.moduleId))].indexOf(lecon.module.id) + 1;
  const nomDuModule = titreNumerote(lecon.module.titre) ? lecon.module.titre : `Module ${numeroModule} · ${lecon.module.titre}`;
  const retour = `/admin/formations/${formation.id}?module=${lecon.module.id}#module-${lecon.module.id}`;

  return (
    <SuiviEnregistrement differe={lecon.statut === "PUBLIEE"}>
      {/* Barre collante (maquette s15, .mde-head) : fil d'Ariane en mots, seul retour au constructeur, sur le module de la
          leçon (déplié à l'arrivée) ; au téléphone, « ‹ Module 1 · Quiz » seulement. À droite : brouillon de
          modification (leçon publiée), enregistrement, statut et sa raison, leçons voisines, aperçu. */}
      <BarreCollante
        fil={
          <nav aria-label="Fil d’Ariane" className="texte-meta min-w-0 truncate text-ink-3 pointer-coarse:-my-3.5 pointer-coarse:py-3.5">
            <Link
              href={retour}
              className="relative cible-tactile inline-flex max-w-full items-center gap-1 transition-colors hover:text-ink @min-[560px]:hidden"
            >
              <ChevronLeft className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">
                {titreNumerote(lecon.module.titre) ? lecon.module.titre : `Module ${numeroModule}`} · {LIBELLE_TYPE[lecon.type]}
              </span>
            </Link>
            <span className="@max-[560px]:hidden">
              <Link href={retour} className="transition-colors hover:text-ink">
                {formation.titre}
              </Link>{" "}
              / {nomDuModule} · {LIBELLE_TYPE[lecon.type]}
            </span>
          </nav>
        }
        actions={
          <>
            <ActionsBrouillon />
            <IndicateurEnregistrement className="@min-[1000px]:min-w-[172px]" />
            <StatutLecon id={lecon.id} statut={lecon.statut} raison={contenuManquantCourt(lecon)} />
            <VoisinesLecon precedente={voisine(plan[rang - 1])} suivante={voisine(plan[rang + 1])} />
            <LienApercu href={`/formations/${formation.slug}/${lecon.slug}`} />
          </>
        }
      />
      <div className="grid min-w-0 -mb-1">
        <h1 className="sr-only">{lecon.titre}</h1>
        <TitreLecon id={lecon.id} titre={lecon.titre} />
      </div>
      {/* Au téléphone, la publication et sa raison sous le titre (la barre collante n'a qu'une ligne). */}
      <StatutLecon id={lecon.id} statut={lecon.statut} raison={contenuManquantCourt(lecon)} emplacement="page" />

      {lecon.type === "TEXTE" ? (
        <ContenuLecon
          leconId={lecon.id}
          contenuInitial={lecon.contenuMd ?? ""}
          version={lecon.contenuMd}
          nom="le texte"
          libelle="Contenu de la leçon en Markdown"
          fichiers
          bacASable={bacASable}
        />
      ) : null}

      {lecon.type === "VIDEO" ? (
        <>
          <VideoVimeo
            leconId={lecon.id}
            vimeoId={lecon.vimeoId}
            videoPrete={Boolean(lecon.vimeoId || lecon.videoCle)}
            dureeSecondes={lecon.dureeSecondes}
            chapitres={chapitresDe(lecon.donnees)}
            versionChapitres={lecon.donnees}
            titre={lecon.titre}
          />
          <section aria-labelledby={`description-${lecon.id}`} className="grid gap-2.5">
            <TitreSection id={`description-${lecon.id}`} titre="Description" aide={`Sous la vidéo${FINE}: liens, fichiers, compléments`} />
            <ContenuLecon
              leconId={lecon.id}
              version={lecon.contenuMd}
              nom="la description"
              contenuInitial={lecon.contenuMd ?? ""}
              libelle="Description sous la vidéo, en Markdown"
              compact
              fichiers
              bacASable={bacASable}
              placeholder="Ce que l’élève lit sous la vidéo"
            />
          </section>
        </>
      ) : null}

      {aIntroduction ? (
        <IntroductionLecon
          leconId={lecon.id}
          version={lecon.contenuMd}
          contenuInitial={lecon.contenuMd ?? ""}
          aide={`Facultative, au-dessus ${lecon.type === "QUIZ" ? "des questions" : lecon.type === "CHECKLIST" ? "des étapes" : "de la consigne"}`}
          bacASable={bacASable}
        />
      ) : null}

      {lecon.type === "QUIZ" ? (
        <EditeurQuiz leconId={lecon.id} version={lecon.donnees} questions={donneesQuizSchema.safeParse(lecon.donnees).data?.questions ?? null} />
      ) : null}
      {lecon.type === "ATELIER" ? (
        <EditeurAtelier leconId={lecon.id} version={lecon.donnees} donnees={donneesAtelierSchema.safeParse(lecon.donnees).data ?? null} />
      ) : null}
      {lecon.type === "CHECKLIST" ? (
        <EditeurChecklist leconId={lecon.id} version={lecon.donnees} elements={donneesChecklistSchema.safeParse(lecon.donnees).data?.elements ?? null} />
      ) : null}
      {lecon.type === "JALON" ? <EditeurJalon leconId={lecon.id} version={lecon.donnees} competences={competencesDe(lecon.donnees)} /> : null}
    </SuiviEnregistrement>
  );
}

function SqueletteEditeur() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement de la leçon…
      </p>
      <div className="-mx-4 flex h-[52px] items-center justify-between border-b border-line px-4 sm:-mx-5 sm:px-5" aria-hidden="true">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-6 w-56" />
      </div>
      <Skeleton className="h-8 w-80 max-w-full" aria-busy="true" />
      <Skeleton className="h-[460px] w-full rounded-panneau" />
    </>
  );
}
