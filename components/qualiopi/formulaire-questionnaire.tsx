"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@ui-sdk/react/toast";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, type FieldErrors, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { repondreQuestionnaire } from "@/app/(eleve)/parcours/actions";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Questions telles que le stagiaire les reçoit : jamais les bonnes réponses d'une évaluation (la page les retire avant
// d'appeler ce composant).
export type QuestionPublique =
  | { id: string; type: "echelle"; intitule: string; obligatoire: boolean; libelleMin: string | null; libelleMax: string | null }
  | { id: string; type: "choix"; intitule: string; obligatoire: boolean; options: string[]; multiple: boolean }
  | { id: string; type: "texte"; intitule: string; obligatoire: boolean };

type Valeurs = Record<string, string | string[] | null>;

const REQUISE = "Répondez à cette question.";
const cle = (i: number) => `q${i}`;

// Un schéma par questionnaire : échelle et choix unique en chaîne (« 1 » à « 5 », index de l'option), choix multiple en
// liste, texte libre ; obligatoire ou non. Les clés sont q0, q1… (un identifiant de question peut contenir un point,
// que React Hook Form lirait comme un chemin).
function schemaDe(questions: QuestionPublique[]) {
  return z.object(
    Object.fromEntries(
      questions.map((q, i) => {
        const s =
          q.type === "texte"
            ? z
                .string()
                .max(4000, `${formaterNombre(4000)} caractères au plus.`)
                .refine((v) => !q.obligatoire || v.trim() !== "", REQUISE)
            : q.type === "choix" && q.multiple
              ? z.array(z.string()).refine((v) => !q.obligatoire || v.length > 0, "Choisissez au moins une réponse.")
              : z
                  .string()
                  .nullable()
                  .refine((v) => !q.obligatoire || v !== null, REQUISE);
        return [cle(i), s];
      }),
    ),
  );
}

function versReponses(questions: QuestionPublique[], valeurs: Valeurs) {
  const reponses: Record<string, number | number[] | string> = {};
  questions.forEach((q, i) => {
    const v = valeurs[cle(i)];
    if (q.type === "texte") {
      if (typeof v === "string" && v.trim()) reponses[q.id] = v.trim();
    } else if (Array.isArray(v)) {
      if (v.length) reponses[q.id] = v.map(Number).sort((a, b) => a - b);
    } else if (typeof v === "string") reponses[q.id] = Number(v);
  });
  return reponses;
}

// Réponses courtes (« Oui », « Plutôt satisfait ») : deux colonnes dès le téléphone
const enColonnes = (options: string[]) => options.length > 1 && options.every((o) => o.length <= 18);

const CHOIX =
  "grid min-h-12 cursor-pointer grid-cols-[18px_minmax(0,1fr)] items-center gap-3 rounded-lg border px-3.5 py-2.5 text-[0.9375rem] transition-[border-color,background-color] duration-150";

export function FormulaireQuestionnaire({
  inscriptionId,
  questionnaireId,
  moment,
  questions,
}: {
  inscriptionId: string;
  questionnaireId: string;
  moment: "UNIQUE" | "ENTREE" | "SORTIE";
  questions: QuestionPublique[];
}) {
  const router = useRouter();
  const brouillon = `questionnaire:${inscriptionId}:${questionnaireId}:${moment}`;
  const schema = useMemo(() => schemaDe(questions), [questions]);
  const form = useForm<Valeurs>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(questions.map((q, i) => [cle(i), q.type === "texte" ? "" : q.type === "choix" && q.multiple ? [] : null])),
  });
  const { isSubmitting, errors } = form.formState;
  const [erreur, setErreur] = useState<string | null>(null);

  const valeurs = useWatch({ control: form.control });
  const repondues = questions.filter((_, i) => {
    const v = valeurs[cle(i)];
    return Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim() !== "";
  }).length;

  // Réponses gardées dans l'onglet tant qu'elles ne sont pas envoyées : une page rechargée les retrouve
  useEffect(() => {
    try {
      const garde: unknown = JSON.parse(sessionStorage.getItem(brouillon) ?? "null");
      if (garde && typeof garde === "object") form.reset({ ...form.getValues(), ...(garde as Valeurs) }, { keepDefaultValues: true });
    } catch {
      // Stockage refusé ou illisible : on repart d'un formulaire vide
    }
    const suivi = form.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        try {
          sessionStorage.setItem(brouillon, JSON.stringify(values));
        } catch {
          // Stockage plein ou refusé : l'envoi marche quand même
        }
      },
    });
    return suivi;
  }, [brouillon, form]);

  // Envoi refusé par le formulaire : la première question sans réponse vient à l'écran et prend le focus
  function invalide(erreurs: FieldErrors<Valeurs>) {
    const premiere = questions.findIndex((_, i) => erreurs[cle(i)]);
    const bloc = premiere >= 0 ? document.getElementById(`question-${premiere}`) : null;
    bloc?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    bloc?.focus({ preventScroll: true });
  }

  async function envoyer(valeurs: Valeurs) {
    setErreur(null);
    const r = await repondreQuestionnaire({ inscriptionId, questionnaireId, moment, reponses: versReponses(questions, valeurs) }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("parcours, questionnaire", e),
    }));
    if (!r.ok) {
      setErreur(r.erreur);
      return;
    }
    try {
      sessionStorage.removeItem(brouillon);
    } catch {
      // Rien à effacer
    }
    toast.success(`Merci${FINE}! Vos réponses sont enregistrées.`);
    router.refresh();
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer, invalide)} className="grid gap-7">
      {questions.map((q, i) => {
        const id = `question-${i}`;
        const message = errors[cle(i)]?.message;
        const idErreur = `${id}-erreur`;
        const legende = (
          <legend id={`${id}-intitule`} className="mb-3 text-base leading-snug font-semibold text-pretty text-ink">
            <span className="donnee mr-2 text-ink-3" aria-hidden="true">
              {i + 1}.
            </span>
            {typographie(q.intitule)}
            {q.obligatoire ? null : <span className="font-normal text-ink-3"> (facultatif)</span>}
          </legend>
        );
        return (
          <fieldset
            key={q.id}
            id={id}
            tabIndex={-1}
            aria-describedby={message ? idErreur : undefined}
            aria-invalid={message ? true : undefined}
            className="grid min-w-0 gap-1 outline-none"
          >
            {legende}
            <Controller
              control={form.control}
              name={cle(i)}
              render={({ field }) => {
                if (q.type === "texte")
                  return (
                    <Textarea
                      rows={3}
                      maxLength={4000}
                      aria-labelledby={`${id}-intitule`}
                      aria-invalid={message ? true : undefined}
                      className="min-h-24"
                      value={typeof field.value === "string" ? field.value : ""}
                      onChange={(e) => field.onChange(e.target.value)}
                      onBlur={field.onBlur}
                    />
                  );
                if (q.type === "echelle")
                  return (
                    <div className="grid gap-2">
                      <RadioGroup
                        aria-labelledby={`${id}-intitule`}
                        value={typeof field.value === "string" ? field.value : null}
                        onValueChange={(v) => field.onChange(v)}
                        className="grid grid-cols-5 gap-2"
                      >
                        {[1, 2, 3, 4, 5].map((n) => {
                          const choisi = field.value === String(n);
                          const borne = n === 1 ? q.libelleMin : n === 5 ? q.libelleMax : null;
                          return (
                            <label
                              key={n}
                              className={cn(
                                "flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 transition-[border-color,background-color] duration-150 sm:flex-row sm:gap-2.5",
                                choisi ? "border-cta bg-choisi" : "border-line-strong bg-surface hover:border-control",
                              )}
                            >
                              <Radio value={String(n)} aria-label={borne ? `${n} sur 5, ${borne}` : `${n} sur 5`} />
                              <span className="donnee text-[0.9375rem] text-ink" aria-hidden="true">
                                {n}
                              </span>
                            </label>
                          );
                        })}
                      </RadioGroup>
                      {q.libelleMin || q.libelleMax ? (
                        <div className="texte-meta flex justify-between gap-4 text-ink-3" aria-hidden="true">
                          <span>{q.libelleMin ? `1${FINE}: ${q.libelleMin}` : null}</span>
                          <span className="text-right">{q.libelleMax ? `5${FINE}: ${q.libelleMax}` : null}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                if (q.multiple)
                  return (
                    <CheckboxGroup
                      aria-labelledby={`${id}-intitule`}
                      value={Array.isArray(field.value) ? field.value : []}
                      onValueChange={(v) => field.onChange(v)}
                      className={cn("gap-2", enColonnes(q.options) && "grid grid-cols-2")}
                    >
                      {q.options.map((option, o) => {
                        const choisi = Array.isArray(field.value) && field.value.includes(String(o));
                        return (
                          <label key={o} className={cn(CHOIX, choisi ? "border-cta bg-choisi" : "border-line-strong bg-surface hover:border-control")}>
                            <Checkbox value={String(o)} />
                            <span>{typographie(option)}</span>
                          </label>
                        );
                      })}
                    </CheckboxGroup>
                  );
                return (
                  <RadioGroup
                    aria-labelledby={`${id}-intitule`}
                    value={typeof field.value === "string" ? field.value : null}
                    onValueChange={(v) => field.onChange(v)}
                    className={cn("gap-2", enColonnes(q.options) && "grid grid-cols-2")}
                  >
                    {q.options.map((option, o) => (
                      <label
                        key={o}
                        className={cn(CHOIX, field.value === String(o) ? "border-cta bg-choisi" : "border-line-strong bg-surface hover:border-control")}
                      >
                        <Radio value={String(o)} />
                        <span>{typographie(option)}</span>
                      </label>
                    ))}
                  </RadioGroup>
                );
              }}
            />
            {q.type === "choix" && q.multiple ? <p className="texte-meta text-ink-3">Plusieurs réponses possibles</p> : null}
            {message ? (
              <p id={idErreur} className="texte-meta text-error">
                {message}
              </p>
            ) : null}
          </fieldset>
        );
      })}

      <div className="sticky bottom-(--barre-onglets,0px) z-10 -mx-5 -mb-6 grid gap-1 rounded-b-[inherit] border-t border-line bg-card px-5 py-3 sm:-mx-6 sm:px-6">
        {erreur ? (
          <p role="alert" className="texte-meta text-error">
            {erreur}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-4">
          <p className="grid text-sm text-ink-2 tabular-nums">
            <span className="font-medium text-ink">
              {repondues} sur {questions.length}
            </span>
            <span className="text-xs text-ink-3">Envoi définitif</span>
          </p>
          <Button type="submit" chargement={isSubmitting}>
            <Send data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Envoyer
          </Button>
        </div>
      </div>
    </form>
  );
}
