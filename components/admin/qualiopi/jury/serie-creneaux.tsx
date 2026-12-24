"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { genererPlanningAction } from "@/app/(admin)/admin/jury/actions";
import { type FormulaireSerie, formulaireSerieSchema } from "@/app/(admin)/admin/jury/schemas";
import { Button } from "@/components/admin/controles";
import { ERREUR_RESEAU, type EpreuveVue, planifiable, pluriel } from "@/components/admin/qualiopi/jury/onglet-jury";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@/components/ui/date-picker";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup } from "@/components/ui/input-group";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { TimeInput } from "@/components/ui/time-input";
import { partiesParis } from "@/lib/heure-paris";
import { attribuerCreneaux, depasseLeJour, genererCreneaux, heureValide, jourExiste } from "@/lib/qualiopi/jury/planning";
import { FINE, INSECABLE } from "@/lib/typographie";

// Génération des horaires en série (comme la feuille de logistique) : heure de début, durée d'un passage, transition
// entre deux candidats, pauses après le n-ième, ordre des candidats. L'aperçu est calculé ici avec les mêmes fonctions
// que le serveur (lib/qualiopi/jury/planning.ts), en heure de Paris, jour de changement d'heure compris.

const est = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

function Minutes({ valeur, onChange, onBlur, min, max, etiquette }: { valeur: number | null; onChange: (v: number | null) => void; onBlur: () => void; min: number; max: number; etiquette?: string }) {
  return (
    <NumberInput min={min} max={max} step={5} value={valeur} onValueChange={(v) => onChange(v)}>
      <NumberInputGroup>
        <NumberInputControl autoComplete="off" onBlur={onBlur} aria-label={etiquette} />
      </NumberInputGroup>
    </NumberInput>
  );
}

export function SerieCreneauxDialog({ epreuve, jourParDefaut, fermer }: { epreuve: EpreuveVue; jourParDefaut: string; fermer: () => void }) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const dejaPlanifies = epreuve.passages.some((p) => planifiable(p, "tous") && p.debut !== null);
  const form = useForm<FormulaireSerie>({
    resolver: zodResolver(formulaireSerieSchema),
    defaultValues: {
      jour: jourParDefaut,
      heureDebut: "09:00",
      dureeMin: epreuve.dureeCreneauMin,
      transitionMin: epreuve.transitionMin,
      pauses: [],
      ordre: "alphabetique",
      portee: "sans_horaire",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const pauses = useFieldArray({ control: form.control, name: "pauses" });
  const v = useWatch({ control: form.control });

  const portee = v.portee ?? "sans_horaire";
  const vises = epreuve.passages.filter((p) => planifiable(p, portee));
  const valide = jourExiste(v.jour ?? "") && heureValide(v.heureDebut ?? "") && est(v.dureeMin) && v.dureeMin > 0 && est(v.transitionMin) && v.transitionMin >= 0;
  const creneaux = valide
    ? genererCreneaux({
        jour: v.jour!,
        heureDebut: v.heureDebut!,
        nombre: vises.length,
        dureeMin: v.dureeMin!,
        transitionMin: v.transitionMin!,
        pauses: (v.pauses ?? []).flatMap((p) => (est(p?.apres) && est(p?.dureeMin) ? [{ apres: p.apres, dureeMin: p.dureeMin }] : [])),
      })
    : [];
  const apercu = attribuerCreneaux(vises, creneaux, v.ordre ?? "alphabetique");
  const tard = valide && depasseLeJour(creneaux, v.jour!);
  const pausesApres = new Set((v.pauses ?? []).map((p) => p?.apres));

  async function envoyer(valeurs: FormulaireSerie) {
    setErreurServeur(null);
    try {
      const r = await genererPlanningAction({ ...valeurs, epreuveId: epreuve.id });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(`${pluriel(r.donnees.planifies, "passage planifié", "passages planifiés")}.`);
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Générer les horaires</DialogTitle>
        <DialogDescription>Un candidat après l’autre, heure de Paris</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Field invalid={errors.jour ? true : undefined} className="col-span-2 gap-1.5">
            <FieldLabel>Date</FieldLabel>
            <Controller
              control={form.control}
              name="jour"
              render={({ field }) => (
                <DatePicker timeZone="Europe/Paris" value={field.value || null} onValueChange={(d) => field.onChange(typeof d === "string" ? d : "")}>
                  <InputGroup className="pr-1">
                    <DatePickerInput onBlur={field.onBlur} />
                    <DatePickerTrigger />
                  </InputGroup>
                  <DatePickerContent />
                </DatePicker>
              )}
            />
            <FieldError match>{errors.jour?.message}</FieldError>
          </Field>
          <Field invalid={errors.heureDebut ? true : undefined} className="col-span-2 gap-1.5">
            <FieldLabel>Premier passage</FieldLabel>
            <Controller
              control={form.control}
              name="heureDebut"
              render={({ field }) => (
                <TimeInput value={field.value || null} onValueChange={(h) => field.onChange(h ?? "")} onBlur={field.onBlur} />
              )}
            />
            <FieldError match>{errors.heureDebut?.message}</FieldError>
          </Field>
          <Field invalid={errors.dureeMin ? true : undefined} className="col-span-1 gap-1.5 sm:col-span-2">
            <FieldLabel>Durée d’un passage (min)</FieldLabel>
            <Controller
              control={form.control}
              name="dureeMin"
              render={({ field }) => <Minutes valeur={field.value ?? null} onChange={field.onChange} onBlur={field.onBlur} min={5} max={480} />}
            />
            <FieldError match>{errors.dureeMin?.message}</FieldError>
          </Field>
          <Field invalid={errors.transitionMin ? true : undefined} className="col-span-1 gap-1.5 sm:col-span-2">
            <FieldLabel>Transition (min)</FieldLabel>
            <Controller
              control={form.control}
              name="transitionMin"
              render={({ field }) => <Minutes valeur={field.value ?? null} onChange={field.onChange} onBlur={field.onBlur} min={0} max={240} />}
            />
            <FieldError match>{errors.transitionMin?.message}</FieldError>
          </Field>
        </div>
        <p className="texte-meta -mt-2 text-ink-3">
          Présentation et questions{FINE}: {epreuve.dureePresentationMin + epreuve.dureeQuestionsMin}
          {INSECABLE}min. La transition laisse au jury le temps de délibérer.
        </p>

        <FieldSet className="grid gap-2">
          <FieldLegend className="text-sm font-medium text-ink">Pauses</FieldLegend>
          {pauses.fields.map((champ, i) => (
            <div key={champ.id} className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              <span>Après le</span>
              <Controller
                control={form.control}
                name={`pauses.${i}.apres`}
                render={({ field }) => (
                  <NumberInput className="w-20" min={1} max={200} step={1} value={field.value ?? null} onValueChange={(n) => field.onChange(n)}>
                    <NumberInputGroup>
                      <NumberInputControl autoComplete="off" onBlur={field.onBlur} aria-label={`Pause ${i + 1}${FINE}: après quel candidat`} />
                    </NumberInputGroup>
                  </NumberInput>
                )}
              />
              <span>e candidat, pause de</span>
              <Controller
                control={form.control}
                name={`pauses.${i}.dureeMin`}
                render={({ field }) => (
                  <div className="w-24">
                    <Minutes valeur={field.value ?? null} onChange={field.onChange} onBlur={field.onBlur} min={5} max={480} etiquette={`Pause ${i + 1}${FINE}: durée en minutes`} />
                  </div>
                )}
              />
              <span>min</span>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => pauses.remove(i)} aria-label={`Retirer la pause ${i + 1}`}>
                <X strokeWidth={1.75} aria-hidden="true" />
              </Button>
              {errors.pauses?.[i] ? (
                <p className="texte-meta basis-full text-error" role="alert">
                  {errors.pauses[i]?.apres?.message ?? errors.pauses[i]?.dureeMin?.message}
                </p>
              ) : null}
            </div>
          ))}
          {pauses.fields.length < 6 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-fit"
              onClick={() => pauses.append({ apres: Math.min(Math.max(1, Math.ceil(vises.length / 2)), 200), dureeMin: 30 })}
            >
              <Plus strokeWidth={1.75} aria-hidden="true" />
              Ajouter une pause
            </Button>
          ) : null}
        </FieldSet>

        <div className="grid gap-5 sm:grid-cols-2">
          <FieldSet className="grid gap-2">
            <FieldLegend className="text-sm font-medium text-ink">Ordre des candidats</FieldLegend>
            <Controller
              control={form.control}
              name="ordre"
              render={({ field }) => (
                <RadioGroup<FormulaireSerie["ordre"]> value={field.value} onValueChange={(o) => o && field.onChange(o)} className="grid gap-1">
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Radio value="alphabetique" />
                    Alphabétique
                  </label>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Radio value="inscription" />
                    Ordre d’inscription
                  </label>
                </RadioGroup>
              )}
            />
          </FieldSet>
          {dejaPlanifies ? (
            <FieldSet className="grid gap-2">
              <FieldLegend className="text-sm font-medium text-ink">Candidats à planifier</FieldLegend>
              <Controller
                control={form.control}
                name="portee"
                render={({ field }) => (
                  <RadioGroup<FormulaireSerie["portee"]> value={field.value} onValueChange={(o) => o && field.onChange(o)} className="grid gap-1">
                    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                      <Radio value="sans_horaire" />
                      Seulement ceux sans horaire
                    </label>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                      <Radio value="tous" />
                      Tous, horaires remplacés
                    </label>
                  </RadioGroup>
                )}
              />
            </FieldSet>
          ) : null}
        </div>

        <section aria-label="Aperçu des horaires" className="grid gap-2">
          <h3 className="text-sm font-medium text-ink">Aperçu</h3>
          {!vises.length ? (
            <p className="texte-meta text-ink-3">Aucun candidat à planifier.</p>
          ) : !valide ? (
            <p className="texte-meta text-ink-3">Complétez la date, l’heure et les durées.</p>
          ) : (
            <ol className="grid max-h-64 divide-y divide-line overflow-y-auto rounded-md border border-line bg-surface">
              {apercu.map(({ passage, creneau }, i) => (
                <li key={passage.id} className="grid grid-cols-[2rem_7.5rem_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-sm">
                  <span className="donnee text-ink-3">{i + 1}</span>
                  <span className="whitespace-nowrap">
                    <span className="donnee">{partiesParis(creneau.debut).heure}</span> à{INSECABLE}
                    <span className="donnee">{partiesParis(creneau.fin).heure}</span>
                  </span>
                  <span className="min-w-0 truncate text-ink">
                    {passage.nom}
                    {pausesApres.has(i + 1) && i < apercu.length - 1 ? <span className="texte-meta text-ink-3"> · puis pause</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {tard ? (
            <Alert variant="attention">
              <CircleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertDescription>Le dernier passage finit après minuit{FINE}: avancez l’heure ou répartissez les candidats sur deux jours.</AlertDescription>
            </Alert>
          ) : null}
          {portee === "tous" && vises.some((p) => p.invitation) ? (
            <p className="texte-meta text-ink-3">Les candidats déjà convoqués dont l’horaire change seront à convoquer de nouveau.</p>
          ) : null}
        </section>

        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting} disabled={!vises.length || tard}>
          {vises.length ? `Planifier ${pluriel(vises.length, "passage", "passages")}` : "Planifier"}
        </Button>
      </DialogFooter>
    </form>
  );
}
