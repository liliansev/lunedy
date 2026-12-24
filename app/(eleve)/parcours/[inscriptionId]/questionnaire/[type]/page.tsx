import { ArrowRight, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { dateLongue } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { EnteteEtape } from "@/components/qualiopi/entete-etape";
import { FormulaireQuestionnaire, type QuestionPublique } from "@/components/qualiopi/formulaire-questionnaire";
import { actionEtape, detailEtape, TITRES_ETAPE } from "@/components/qualiopi/textes-parcours";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { MomentReponse } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { cleEtapeQuestionnaire, type ParcoursInscription, parcoursInscription, typeDuSlug } from "@/lib/qualiopi/parcours";
import { questionnairePour } from "@/lib/qualiopi/questionnaires";
import { exigerUtilisateur } from "@/lib/session";
import { FINE, pourcentage, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { QuestionQuestionnaire } from "@/lib/validations/qualiopi";

export const metadata: Metadata = { title: "Questionnaire" };

// Un questionnaire du parcours : /parcours/<inscription>/questionnaire/<type>?moment=entree|sortie (le moment pour
// l'évaluation des acquis seulement ; sans lui, celui qui reste à faire). À faire : le formulaire, sans les bonnes
// réponses d'une évaluation. Fait : la date d'envoi et, pour une évaluation, le score (et à la sortie, l'écart avec
// l'entrée). Pas encore ouvert : quand il s'ouvrira.

// Les questions sans ce que le stagiaire ne doit pas voir (bonnes réponses d'une évaluation)
function publiques(questions: QuestionQuestionnaire[]): QuestionPublique[] {
  return questions.map((q) =>
    q.type === "echelle"
      ? { id: q.id, type: "echelle", intitule: q.intitule, obligatoire: q.obligatoire, libelleMin: q.libelleMin ?? null, libelleMax: q.libelleMax ?? null }
      : q.type === "choix"
        ? { id: q.id, type: "choix", intitule: q.intitule, obligatoire: q.obligatoire, options: q.options, multiple: q.multiple }
        : { id: q.id, type: "texte", intitule: q.intitule, obligatoire: q.obligatoire },
  );
}

function momentDemande(parcours: ParcoursInscription, valeur: string | string[] | undefined): MomentReponse {
  const v = typeof valeur === "string" ? valeur.toUpperCase() : null;
  if (v === "ENTREE" || v === "SORTIE") return v;
  // Sans moment : la sortie dès que l'entrée est faite et la sortie ouverte (faite comprise), sinon l'entrée
  const sortie = parcours.etapes.find((e) => e.cle === "evaluation_sortie");
  const entree = parcours.etapes.find((e) => e.cle === "evaluation_entree");
  return entree?.etat === "faite" && sortie && sortie.etat !== "fermee" ? "SORTIE" : "ENTREE";
}

// « +20 points », « −10 points », « même score »
function ecart(sortie: number, entree: number) {
  const d = Math.round(sortie - entree);
  if (d === 0) return "même score qu’à l’entrée";
  return `${d > 0 ? "+" : "−"}${Math.abs(d)}${FINE}point${Math.abs(d) > 1 ? "s" : ""} depuis l’entrée`;
}

export default async function PageQuestionnaire({ params, searchParams }: PageProps<"/parcours/[inscriptionId]/questionnaire/[type]">) {
  const [{ inscriptionId, type: slug }, recherche] = await Promise.all([params, searchParams]);
  const type = typeDuSlug(slug);
  if (!type) notFound();
  const utilisateur = await exigerUtilisateur();
  await connection();
  const parcours = await parcoursInscription(utilisateur.id, inscriptionId);
  if (!parcours) notFound();
  const moment: MomentReponse = type === "EVALUATION" ? momentDemande(parcours, recherche.moment) : "UNIQUE";
  const cle = cleEtapeQuestionnaire(type, moment);
  const etape = parcours.etapes.find((e) => e.cle === cle);
  const questionnaire = await questionnairePour(parcours.formation.id, type);
  if (!cle || !etape || !questionnaire) notFound();

  const chapo = type === "EVALUATION" ? TITRES_ETAPE[cle] : undefined;
  const entete = <EnteteEtape parcours={parcours} titre={typographie(questionnaire.titre)} chapo={chapo} />;

  if (etape.etat === "fermee") {
    return (
      <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
        {entete}
        <Card className="px-5 sm:px-6">
          <EtatVide Icone={Clock} titre="Pas encore ouvert" alignement="gauche" className="py-4">
            {detailEtape(etape, parcours.statut)}
          </EtatVide>
        </Card>
      </main>
    );
  }

  if (etape.etat === "faite") {
    const reponses =
      type === "EVALUATION"
        ? await prisma.reponseQuestionnaire.findMany({
            where: { inscriptionId: parcours.id, questionnaire: { type: "EVALUATION" } },
            select: { moment: true, score: true },
          })
        : [];
    const score = reponses.find((r) => r.moment === moment)?.score ?? null;
    const scoreEntree = moment === "SORTIE" ? (reponses.find((r) => r.moment === "ENTREE")?.score ?? null) : null;
    const suite = parcours.prochaine;
    return (
      <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
        {entete}
        <Card className="gap-4 px-5 py-5 sm:px-6">
          <Etat ton="succes">{etape.faiteLe ? `Réponses envoyées le ${dateLongue(etape.faiteLe)}` : "Réponses envoyées"}</Etat>
          {score !== null ? (
            <div className="grid gap-1">
              <p className="texte-meta text-ink-3">{moment === "SORTIE" ? "Votre résultat à la sortie" : "Votre résultat à l’entrée"}</p>
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="donnee text-3xl font-semibold text-ink">{pourcentage(score)}</span>
                {scoreEntree !== null ? <span className="texte-meta text-ink-2">{`${ecart(score, scoreEntree)} (${pourcentage(scoreEntree)})`}</span> : null}
              </p>
            </div>
          ) : (
            <p className="text-ink-2">Merci, vos réponses aident l’équipe à adapter la formation.</p>
          )}
          {suite?.href ? (
            <Link href={suite.href} className={cn(buttonVariants(), "self-start")}>
              {actionEtape(suite)}
              <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/parcours" className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
              Retour au parcours
            </Link>
          )}
        </Card>
      </main>
    );
  }

  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      {entete}
      <Card className="gap-6 px-5 py-6 sm:px-6">
        {questionnaire.introduction ? <p className="max-w-texte text-pretty text-ink-2">{typographie(questionnaire.introduction)}</p> : null}
        <FormulaireQuestionnaire
          inscriptionId={parcours.id}
          questionnaireId={questionnaire.id}
          moment={moment}
          questions={publiques(questionnaire.questions)}
        />
      </Card>
    </main>
  );
}
