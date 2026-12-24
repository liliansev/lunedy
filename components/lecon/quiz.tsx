"use client";

import { ArrowLeft, Check, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { soumettreQuiz, verifierReponse } from "@/app/(eleve)/formations/actions";
import { useSuiviLecons } from "@/components/lecon/suivi-lecons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { FINE as NB, pourcentage, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { SEUIL_QUIZ } from "@/lib/lecon-bornes";
const ERREUR_RESEAU = "La réponse n’a pas pu être vérifiée. Vérifiez votre connexion puis réessayez.";

type Correction = { juste: boolean; bonne: number; explication: string | null };
type Bilan = { score: number; total: number; pourcentage: number; reussi: boolean };

// Score en Figure (voix chiffre-cle). Réussi, « 4/4 » suffit (2026-11-13 : plus de « 100 % » à côté, qui le redisait) ;
// sous le seuil, le pourcentage en mono 16 px, en rouge, sur la même ligne de base, pour le comparer aux 70 % demandés.
function Score({ score, total, reussi }: { score: number; total: number; reussi: boolean }) {
  return (
    <div className="flex items-baseline gap-2.5" aria-hidden="true">
      <b className="chiffre-cle">
        {score}/{total}
      </b>
      {reussi ? null : <span className="text-base font-semibold text-error tabular-nums">{pourcentage((score / total) * 100)}</span>}
    </div>
  );
}

// « Quiz réussi » : le surligneur jaune sous « réussi », le moment positif de l'écran.
function TitreReussi() {
  return (
    <>
      Quiz <span className="surligneur">réussi</span>
    </>
  );
}

// Quiz : une question à la fois, correction et explication après « Valider », score final ; 70 % de bonnes réponses
// valident la leçon. La correction se fait sur le serveur. Déjà réussi : le meilleur score d'abord, avec « Refaire le
// quiz ». Échoué : retour à la leçon précédente proposé. « Leçon suivante » est au pied de la leçon (ActionsLecon, en
// principal une fois le quiz réussi) : pas ici.
export function Quiz({
  leconId,
  version,
  questions,
  dejaReussi,
  meilleur = null,
  precedente = null,
}: {
  leconId: string;
  version: string;
  questions: { question: string; options: string[] }[];
  dejaReussi: boolean;
  meilleur?: { score: number; total: number } | null;
  precedente?: string | null;
}) {
  const router = useRouter();
  const suivi = useSuiviLecons();
  // Un quiz déjà réussi s'ouvre sur son meilleur score ; « Refaire le quiz » lance les questions.
  const [rappel, setRappel] = useState(dejaReussi && meilleur !== null);
  const [index, setIndex] = useState(0);
  const [choix, setChoix] = useState<number | null>(null);
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [reponses, setReponses] = useState<number[]>([]);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  // Quiz modifié pendant que la page était gardée par Next (autre version reçue du serveur) : la partie en cours ne
  // correspond plus aux questions, elle repart du début (R-ELE-B).
  const [versionVue, setVersionVue] = useState(version);
  if (version !== versionVue) {
    setVersionVue(version);
    setRappel(dejaReussi && meilleur !== null);
    setIndex(0);
    setChoix(null);
    setCorrection(null);
    setReponses([]);
    setBilan(null);
  }
  const [enCours, demarrer] = useTransition();
  const idQuestion = useId();
  const action = useRef<HTMLButtonElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  // Le bouton reste désactivé tant que la transition court : le focus se pose une fois qu'elle est finie.
  const aFocaliser = useRef<"action" | "titre" | null>(null);
  useEffect(() => {
    if (enCours || !aFocaliser.current) return;
    if (aFocaliser.current === "action") action.current?.focus();
    else zone.current?.querySelector<HTMLElement>("h2")?.focus();
    aFocaliser.current = null;
  }, [enCours, correction, bilan]);

  const total = questions.length;
  const question = questions[index];
  const derniere = index === total - 1;

  function valider() {
    if (choix === null) return;
    const repondu = choix;
    demarrer(async () => {
      try {
        const r = await verifierReponse({ leconId, version, index, choix: repondu });
        if (!r.ok) return void toast.error(r.erreur);
        setCorrection(r.donnees);
        setReponses((avant) => [...avant.slice(0, index), repondu]);
        aFocaliser.current = "action";
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  function continuer() {
    if (!derniere) {
      setIndex(index + 1);
      setChoix(null);
      setCorrection(null);
      requestAnimationFrame(() => zone.current?.querySelector<HTMLElement>("[data-slot=radio]")?.focus());
      return;
    }
    demarrer(async () => {
      try {
        const r = await soumettreQuiz({ leconId, version, reponses });
        if (!r.ok) return void toast.error(r.erreur);
        setBilan(r.donnees);
        if (r.donnees.reussi) {
          // Le fil et le compteur basculent tout de suite ; la page suit en arrière-plan.
          suivi?.marquer(leconId, true);
          startTransition(() => router.refresh());
        }
        aFocaliser.current = "titre";
      } catch (erreur) {
        console.error(erreur);
        toast.error("Le résultat n’a pas pu être enregistré. Vérifiez votre connexion puis réessayez.");
      }
    });
  }

  function recommencer() {
    setRappel(false);
    setIndex(0);
    setChoix(null);
    setCorrection(null);
    setReponses([]);
    setBilan(null);
    requestAnimationFrame(() => zone.current?.querySelector<HTMLElement>("[data-slot=radio]")?.focus());
  }

  if (rappel && meilleur) {
    return (
      <div ref={zone} className="grid max-w-lecon justify-items-start gap-3">
        <Score score={meilleur.score} total={meilleur.total} reussi />
        <h2 className="titre-section">
          <TitreReussi />
          <span className="sr-only">
            {NB}: votre meilleur score est de {meilleur.score} sur {meilleur.total}
          </span>
        </h2>
        <p className="text-ink-2">La leçon reste validée si vous le refaites.</p>
        <Button variant="outline" onClick={recommencer}>
          <RotateCcw strokeWidth={1.75} aria-hidden="true" />
          Refaire le quiz
        </Button>
      </div>
    );
  }

  if (bilan) {
    return (
      <div ref={zone} className="grid max-w-lecon justify-items-start gap-3">
        <Score score={bilan.score} total={bilan.total} reussi={bilan.reussi} />
        <h2 tabIndex={-1} className="titre-section outline-none">
          {bilan.reussi ? <TitreReussi /> : "Encore un effort"}
          <span className="sr-only">
            {NB}: {bilan.score} sur {bilan.total}, {pourcentage(bilan.pourcentage)}
          </span>
        </h2>
        <p className="text-ink-2">
          {/* Une ligne : le seuil est la règle ; « Revoir la leçon précédente » est un bouton. */}
          {bilan.reussi ? "Leçon validée, passez à la suivante." : `${SEUIL_QUIZ}${NB}% de bonnes réponses pour valider.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant={bilan.reussi || precedente ? "outline" : "default"} onClick={recommencer}>
            <RotateCcw strokeWidth={1.75} aria-hidden="true" />
            Recommencer
          </Button>
          {!bilan.reussi && precedente ? (
            <Link href={precedente} className={buttonVariants()}>
              <ArrowLeft strokeWidth={1.75} aria-hidden="true" />
              Revoir la leçon précédente
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div ref={zone} className="grid max-w-lecon gap-4">
      {/* Où en est le quiz : la barre, puis le compte en mono à sa droite (2026-11-13 : plus de surtitre « Question 1 sur
          4 » au-dessus de la question, qui faisait dire « question » trois fois avec le fil « Questions » dessous). */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <span className="flex gap-[3px]" aria-hidden="true">
          {questions.map((_, i) => (
            <i
              key={i}
              className={cn(
                "h-2 flex-1 rounded-[3px] transition-colors duree-progression",
                i < index || (i === index && correction) ? "bg-primary" : "bg-sunken dark:shadow-[inset_0_0_0_1px_var(--line-strong)]",
              )}
            />
          ))}
        </span>
        <span className="donnee text-xs text-ink-2">
          <span aria-hidden="true">
            {index + 1}/{total}
          </span>
          <span className="sr-only">
            Question {index + 1} sur {total}
          </span>
        </span>
      </div>

      <fieldset className="grid min-w-0 gap-2">
        <legend id={idQuestion} className="titre-section mb-2.5">
          {typographie(question.question)}
        </legend>
        <RadioGroup
          aria-labelledby={idQuestion}
          value={choix === null ? null : String(choix)}
          onValueChange={(valeur) => {
            if (valeur !== null) setChoix(Number(valeur));
          }}
          disabled={correction !== null || enCours}
          className="gap-2"
        >
          {question.options.map((option, i) => {
            const juste = correction !== null && i === correction.bonne;
            const fausse = correction !== null && i === choix && !correction.juste;
            return (
              <label
                key={i}
                className={cn(
                  "grid min-h-12 cursor-pointer grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-[0.9375rem] transition-[border-color,background-color] duration-150",
                  // Réponse choisie : contour encre franc (jaune en sombre) sur voile jaune, comme une ligne choisie ;
                  // le survol ne la ramène pas au gris.
                  choix === i && !correction ? "border-cta bg-choisi" : !correction && "hover:border-control",
                  juste && "border-success bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))]",
                  fausse && "border-error bg-error-soft",
                  correction && "cursor-default",
                )}
              >
                <Radio value={String(i)} />
                <span>{typographie(option)}</span>
                {juste ? <Check className="size-[18px] text-success" strokeWidth={2.25} aria-label="Bonne réponse" /> : null}
                {fausse ? <X className="size-[18px] text-error" strokeWidth={2.25} aria-label="Votre réponse, fausse" /> : null}
              </label>
            );
          })}
        </RadioGroup>
      </fieldset>

      {correction ? (
        <div
          role="status"
          className={cn(
            "rounded-lg border bg-surface-2 px-3.5 py-3 text-[0.9375rem] text-ink-2",
            correction.juste ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)]" : "border-[color-mix(in_srgb,var(--error)_40%,transparent)]",
          )}
        >
          <b className="text-ink">{correction.juste ? "Bonne réponse." : "Pas tout à fait."}</b>
          {correction.explication ? ` ${typographie(correction.explication)}` : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="texte-meta text-ink-3">
          {dejaReussi ? "Déjà validé · " : ""}Seuil de réussite{NB}: <span className="donnee">{pourcentage(SEUIL_QUIZ)}</span>
        </span>
        <Button ref={action} onClick={correction ? continuer : valider} chargement={enCours} disabled={!correction && choix === null}>
          {correction ? (derniere ? "Voir mon résultat" : "Question suivante") : "Valider"}
        </Button>
      </div>
    </div>
  );
}
