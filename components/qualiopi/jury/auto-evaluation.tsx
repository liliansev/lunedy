"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@ui-sdk/react/toast";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { enregistrerAutoEvaluationAction } from "@/app/(eleve)/parcours/epreuve-actions";
import { dateCourte, heure } from "@/components/eleve/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import { echecAction } from "@/lib/action-echouee";
import type { ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { FINE, typographie } from "@/lib/typographie";
import { valeurNoteSchema } from "@/lib/validations/jury";

// Auto-évaluation facultative du candidat avant son passage, sur la grille de l'épreuve : pour chaque critère, « Non
// acquis », « En partie » ou « Acquis » (0, 1 ou 2, comme le jury), sans observation. Enregistrée par le bouton, rouverte
// avec ses valeurs, modifiable jusqu'au début du passage. Le jury la voit en regard de ses propres notes.

export type CompetenceAutoEvaluation = { id: string; code: string; intitule: string; criteres: { id: string; texte: string }[] };

// Libellés courts : les trois tiennent sur une ligne à 393 px (« Partiellement acquis » dans la grille du jury)
const CHOIX: { valeur: ValeurNote; libelle: string }[] = [
  { valeur: 0, libelle: "Non acquis" },
  { valeur: 1, libelle: "En partie" },
  { valeur: 2, libelle: "Acquis" },
];

const schema = z.object({
  notes: z
    .record(z.string(), valeurNoteSchema.optional())
    .refine((n) => Object.values(n).some((v) => v !== undefined), "Notez au moins un critère avant d’enregistrer."),
});
type Valeurs = z.infer<typeof schema>;

const remplies = (notes: Valeurs["notes"]) =>
  Object.fromEntries(Object.entries(notes).filter((e): e is [string, ValeurNote] => e[1] !== undefined)) as Record<string, ValeurNote>;

export function AutoEvaluation({
  inscriptionId,
  passageId,
  competences,
  initiales,
  enregistreLe,
}: {
  inscriptionId: string;
  passageId: string;
  competences: CompetenceAutoEvaluation[];
  initiales: Record<string, ValeurNote>;
  enregistreLe: Date | null;
}) {
  const router = useRouter();
  const form = useForm<Valeurs>({ resolver: zodResolver(schema), defaultValues: { notes: initiales } });
  const { isSubmitting, isDirty, errors } = form.formState;
  const notes = useWatch({ control: form.control, name: "notes" });
  const total = competences.reduce((n, c) => n + c.criteres.length, 0);
  const notees = Object.values(notes ?? {}).filter((v) => v !== undefined).length;

  async function envoyer(valeurs: Valeurs) {
    const r = await enregistrerAutoEvaluationAction({ inscriptionId, passageId, notes: remplies(valeurs.notes) }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("parcours, auto-évaluation", e),
    }));
    if (!r.ok) {
      form.setError("root", { message: r.erreur });
      return;
    }
    form.reset(valeurs);
    toast.success("Auto-évaluation enregistrée.");
    router.refresh();
  }

  // Le refus du schéma porte sur l'ensemble des notes (clé `message` de l'erreur, qu'un identifiant de critère ne prend pas)
  const messageNotes = errors.notes?.message;
  const erreur = errors.root?.message ?? (typeof messageNotes === "string" ? messageNotes : undefined);

  return (
    <Card className="gap-5 px-5 py-5 sm:px-6">
      <div className="grid gap-1">
        <h2 className="titre-carte">Votre auto-évaluation</h2>
        <p className="texte-meta text-ink-3">Facultative, le jury la voit</p>
      </div>
      <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-6 @container">
        {competences.map((c) => (
          <fieldset key={c.id} className="grid min-w-0">
            <legend className="mb-1 text-base leading-snug font-semibold text-pretty text-ink">
              <span className="donnee mr-2 text-ink-3">{c.code}</span>
              {typographie(c.intitule)}
            </legend>
            <ul className="grid">
              {c.criteres.map((cr) => (
                <li
                  key={cr.id}
                  className="grid gap-2 border-t border-line py-3 first:border-t-0 @min-[620px]:grid-cols-[minmax(0,1fr)_auto] @min-[620px]:items-center @min-[620px]:gap-6"
                >
                  <p id={`critere-${cr.id}`} className="text-[0.9375rem] leading-snug text-pretty text-ink-2">
                    {typographie(cr.texte)}
                  </p>
                  <Controller
                    control={form.control}
                    name={`notes.${cr.id}`}
                    render={({ field }) => (
                      <SegmentedControl
                        aria-labelledby={`critere-${cr.id}`}
                        value={field.value === undefined ? null : String(field.value)}
                        onValueChange={(v) => {
                          const lu = valeurNoteSchema.safeParse(Number(v));
                          if (lu.success) field.onChange(lu.data);
                        }}
                        disabled={isSubmitting}
                        largeur="pleine"
                        className="@min-[620px]:w-auto"
                      >
                        <SegmentedControlIndicator />
                        {CHOIX.map((choix) => (
                          <SegmentedControlItem key={choix.valeur} value={String(choix.valeur)}>
                            {choix.libelle}
                          </SegmentedControlItem>
                        ))}
                      </SegmentedControl>
                    )}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        ))}

        <div className="grid justify-items-start gap-2 border-t border-line pt-4">
          {erreur ? (
            <p role="alert" className="texte-meta text-error">
              {erreur}
            </p>
          ) : null}
          <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
            Enregistrer mon auto-évaluation
          </Button>
          <p className="texte-meta text-ink-3" aria-live="polite">
            <span className="donnee">{`${notees}${FINE}/${FINE}${total}`}</span>
            {notees > 1 ? " critères notés" : " critère noté"}
            {enregistreLe && !isDirty ? ` · enregistrée le ${dateCourte(enregistreLe)} à ${heure(enregistreLe)}` : isDirty ? " · non enregistrée" : ""}
          </p>
        </div>
      </form>
    </Card>
  );
}
