import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { InterrupteurActif } from "@/components/admin/qualiopi/questionnaires/interrupteur-actif";
import { BoutonNouveauQuestionnaire } from "@/components/admin/qualiopi/questionnaires/nouveau-questionnaire";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/db";
import { modelesQuestionnaires } from "@/lib/qualiopi/modeles";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { LIBELLES_QUESTIONNAIRE, TYPES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

export const metadata: Metadata = { title: "Questionnaires" };

// Indicateurs du référentiel national qualité que chaque type de questionnaire documente
const INDICATEURS: Record<(typeof TYPES_QUESTIONNAIRE)[number], string> = {
  BESOINS: "Indicateurs 4 et 26",
  EVALUATION: "Indicateurs 8 et 11",
  SATISFACTION_CHAUD: "Indicateur 30",
  SATISFACTION_FROID: "Indicateur 30",
};

// Questionnaires du pack Qualiopi, rangés par type : portée (toutes les formations ou une seule), nombre de réponses,
// interrupteur Actif sans mot à côté (un seul actif par type et par portée). « Nouveau questionnaire » part d'un modèle ou d'une page vide.
export default function PageQuestionnaires() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-6 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Questionnaires />
      </Suspense>
    </main>
  );
}

async function Questionnaires() {
  await exigerAdmin();
  const [questionnaires, formations] = await Promise.all([
    prisma.questionnaire.findMany({
      orderBy: [{ actif: "desc" }, { updatedAt: "desc" }],
      select: { id: true, type: true, titre: true, actif: true, formation: { select: { titre: true } }, _count: { select: { reponses: true } } },
    }),
    prisma.formation.findMany({ orderBy: { titre: "asc" }, select: { id: true, titre: true } }),
  ]);
  const modeles = modelesQuestionnaires().map((m) => ({ type: m.type, note: m.note }));

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Questionnaires"
        total={questionnaires.length}
        action={<BoutonNouveauQuestionnaire formations={formations} modeles={modeles} />}
      />

      {questionnaires.length ? (
        TYPES_QUESTIONNAIRE.map((type) => {
          const duType = questionnaires.filter((q) => q.type === type);
          return (
            <section key={type} aria-labelledby={`type-${type}`} className="grid gap-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <h2 id={`type-${type}`} className="titre-section">
                  {LIBELLES_QUESTIONNAIRE[type]}
                </h2>
                <p className="texte-meta text-ink-3">{INDICATEURS[type]}</p>
              </div>
              <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
                {duType.length ? (
                  <ul aria-label={LIBELLES_QUESTIONNAIRE[type]}>
                    {duType.map((q) => (
                      <li
                        key={q.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-line px-ligne py-3.5 first:border-t-0"
                      >
                        <div className="grid min-w-0 gap-0.5">
                          <Link
                            href={`/admin/questionnaires/${q.id}`}
                            className="relative truncate text-sm font-semibold text-ink transition-colors hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
                          >
                            {q.titre}
                          </Link>
                          <p className="texte-meta truncate text-ink-3">
                            {q.formation?.titre ?? "Toutes les formations"} · <span className="donnee">{formaterNombre(q._count.reponses)}</span> réponse
                            {q._count.reponses > 1 ? "s" : ""}
                          </p>
                        </div>
                        <InterrupteurActif id={q.id} titre={q.titre} actif={q.actif} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-ligne py-3.5 text-sm text-ink-3">Aucun questionnaire de ce type</p>
                )}
              </Card>
            </section>
          );
        })
      ) : (
        <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
          <EtatVide Icone={ClipboardList} titre="Aucun questionnaire">
            Partez d’un modèle prêt à l’emploi
          </EtatVide>
        </Card>
      )}
    </>
  );
}

function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des questionnaires…
      </p>
      <div className="flex items-start justify-between gap-4" aria-busy="true">
        <div className="grid gap-2">
          <Skeleton className="h-8 w-56 max-w-full" />
        </div>
        <Skeleton className="h-10 w-48 rounded-md" />
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="grid gap-2.5" aria-hidden="true">
          <Skeleton className="h-6 w-48" />
          <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
            <div className="grid gap-2 px-ligne py-3.5">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3.5 w-40" />
            </div>
          </Card>
        </div>
      ))}
    </>
  );
}
