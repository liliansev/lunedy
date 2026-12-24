import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { EditeurQuestionnaire } from "@/components/admin/qualiopi/questionnaires/editeur-questionnaire";
import { InterrupteurActif } from "@/components/admin/qualiopi/questionnaires/interrupteur-actif";
import { FiltresResultats } from "@/components/admin/qualiopi/questionnaires/filtres-resultats";
import { MenuQuestionnaire } from "@/components/admin/qualiopi/questionnaires/menu-questionnaire";
import { type Onglet, OngletsQuestionnaire } from "@/components/admin/qualiopi/questionnaires/onglets-questionnaire";
import { ResultatsQuestionnaire } from "@/components/admin/qualiopi/questionnaires/resultats";
import { Skeleton } from "@/components/ui/skeleton";
import type { MomentReponse } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { lireQuestions, resultatsQuestionnaire, sessionsDuQuestionnaire } from "@/lib/qualiopi/resultats-questionnaires";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";
import { LIBELLES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

export async function generateMetadata({ params }: PageProps<"/admin/questionnaires/[id]">): Promise<Metadata> {
  const { id } = await params;
  await exigerAdmin();
  const q = await prisma.questionnaire.findUnique({ where: { id }, select: { titre: true } });
  if (!q) notFound();
  return { title: `${q.titre} · Questionnaire` };
}

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" });

// Un questionnaire : onglet Questions (éditeur) et onglet Résultats (filtres par session et, pour l'évaluation, par
// moment ; export CSV). ?onglet=resultats ouvre les résultats.
export default function PageQuestionnaire({ params, searchParams }: PageProps<"/admin/questionnaires/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Questionnaire params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Questionnaire({ params, searchParams }: Pick<PageProps<"/admin/questionnaires/[id]">, "params" | "searchParams">) {
  await exigerAdmin();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const q = await prisma.questionnaire.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      formationId: true,
      titre: true,
      introduction: true,
      actif: true,
      questions: true,
      formation: { select: { titre: true } },
      _count: { select: { reponses: true } },
    },
  });
  if (!q) notFound();
  const questions = lireQuestions(q.questions);
  const evaluation = q.type === "EVALUATION";

  const onglet: Onglet = premier(recherche.onglet) === "resultats" ? "resultats" : "questions";
  const momentLu = premier(recherche.moment);
  const moment: MomentReponse | null = evaluation && momentLu === "entree" ? "ENTREE" : evaluation && momentLu === "sortie" ? "SORTIE" : null;
  const [sessions, formations] = await Promise.all([
    sessionsDuQuestionnaire(q.id, q.formationId),
    prisma.formation.findMany({ orderBy: { titre: "asc" }, select: { id: true, titre: true } }),
  ]);
  const sessionLue = premier(recherche.session);
  const sessionId = sessions.some((s) => s.id === sessionLue) ? (sessionLue ?? null) : null;
  const [resultats, parMoment] = await Promise.all([
    resultatsQuestionnaire(q.id, questions, { sessionId, moment }),
    prisma.reponseQuestionnaire.groupBy({
      by: ["moment"],
      where: { questionnaireId: q.id, ...(sessionId ? { inscription: { sessionId } } : {}) },
      _count: { _all: true },
    }),
  ]);
  const compte = (m?: MomentReponse) => formaterNombre(parMoment.filter((g) => !m || g.moment === m).reduce((n, g) => n + g._count._all, 0));

  return (
    <>
      <Link
        href="/admin/questionnaires"
        className="relative cible-tactile texte-meta -mb-2 inline-flex w-fit items-center gap-1.5 text-ink-3 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Questionnaires
      </Link>
      <EntetePage
        titre={q.titre}
        // Le type, et la formation seulement quand le questionnaire lui est propre : « Toutes les formations » est le cas
        // ordinaire, dit par le champ Portée. L'état se règle par l'interrupteur, seul endroit où il s'écrit.
        description={q.formation ? `${LIBELLES_QUESTIONNAIRE[q.type]} · ${q.formation.titre}` : LIBELLES_QUESTIONNAIRE[q.type]}
        action={<InterrupteurActif id={q.id} titre={q.titre} actif={q.actif} libelle />}
        menu={<MenuQuestionnaire id={q.id} titre={q.titre} actif={q.actif} reponses={q._count.reponses} />}
      />
      <OngletsQuestionnaire
        initial={onglet}
        compte={formaterNombre(q._count.reponses)}
        questions={
          <EditeurQuestionnaire
            // Une nouvelle version enregistrée ailleurs remonte l'éditeur sur les valeurs de la base
            key={`${q.id}-${q._count.reponses > 0}`}
            questionnaire={{ id: q.id, type: q.type, formationId: q.formationId, titre: q.titre, introduction: q.introduction, actif: q.actif, questions }}
            formations={formations}
            reponses={q._count.reponses}
          />
        }
        resultats={
          <ResultatsQuestionnaire
            resultats={resultats}
            type={q.type}
            filtres={
              <FiltresResultats
                questionnaireId={q.id}
                sessions={sessions.map((s) => ({ id: s.id, libelle: `${s.nom} · ${s.formation.titre} · ${DATE.format(s.debut)}` }))}
                session={sessionId}
                moment={moment === "ENTREE" || moment === "SORTIE" ? moment : null}
                evaluation={evaluation}
                compteurs={{ tous: compte(), entree: compte("ENTREE"), sortie: compte("SORTIE") }}
              />
            }
          />
        }
      />
    </>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement du questionnaire…
      </p>
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="h-[46px] w-64" />
      <div className="grid gap-3" aria-hidden="true">
        <Skeleton className="h-48 w-full rounded-panneau" />
        <Skeleton className="h-64 w-full rounded-panneau" />
      </div>
    </>
  );
}
