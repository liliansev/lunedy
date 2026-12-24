"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerEpreuveAction } from "@/app/(admin)/admin/jury/actions";
import { type FormulaireEpreuve, formulaireEpreuveSchema } from "@/app/(admin)/admin/jury/schemas";
import { Button, Input } from "@/components/admin/controles";
import { ERREUR_RESEAU, type GrilleChoixVue } from "@/components/admin/qualiopi/jury/onglet-jury";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@/components/ui/number-input";
import { Radio, RadioGroup } from "@/components/ui/radio";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FINE, INSECABLE } from "@/lib/typographie";
import { LIBELLES_MODALITE_EPREUVE, MODALITES_EPREUVE } from "@/lib/validations/jury";

// Fenêtre « Nouvelle épreuve » / « Modifier l'épreuve » de l'onglet Jury : grille, intitulé facultatif, présentiel avec
// son lieu ou visio avec son lien, durées de la présentation et des questions. Une fois des notes posées (`figee`), la
// grille et les durées sont verrouillées (le serveur le revérifie) ; le reste se modifie toujours.
export function FormulaireEpreuveDialog({
  id,
  sessionId,
  grilles,
  valeurs,
  figee = false,
  fermer,
}: {
  id?: string;
  sessionId: string;
  grilles: GrilleChoixVue[];
  valeurs: FormulaireEpreuve;
  figee?: boolean;
  fermer: () => void;
}) {
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<FormulaireEpreuve>({ resolver: zodResolver(formulaireEpreuveSchema), defaultValues: valeurs });
  const { errors, isSubmitting } = form.formState;
  const [modalite, intitule] = useWatch({ control: form.control, name: ["modalite", "intitule"] });
  const choix = grilles.map((g) => ({ value: g.id, label: g.archivee ? `${g.titre} (archivée)` : g.titre }));

  async function envoyer(v: FormulaireEpreuve) {
    setErreurServeur(null);
    try {
      const r = await enregistrerEpreuveAction({ ...v, id, sessionId });
      if (!r.ok) return setErreurServeur(r.erreur);
      fermer();
      toast.success(id ? "Épreuve modifiée." : "Épreuve créée. Ajoutez maintenant les stagiaires.");
      router.refresh();
    } catch (e) {
      console.error(e);
      setErreurServeur(ERREUR_RESEAU);
    }
  }

  const duree = (nom: "dureePresentationMin" | "dureeQuestionsMin", libelle: string) => (
    <Field invalid={errors[nom] ? true : undefined} className="gap-1.5" disabled={figee}>
      <FieldLabel>{libelle}</FieldLabel>
      <Controller
        control={form.control}
        name={nom}
        render={({ field }) => (
          <NumberInput min={0} max={240} step={5} value={field.value ?? null} onValueChange={(v) => field.onChange(v)} disabled={figee}>
            <NumberInputGroup>
              <NumberInputControl ref={field.ref} autoComplete="off" onBlur={field.onBlur} />
            </NumberInputGroup>
          </NumberInput>
        )}
      />
      <FieldError match>{errors[nom]?.message}</FieldError>
    </Field>
  );

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>{id ? "Modifier l’épreuve" : "Nouvelle épreuve"}</DialogTitle>
        <DialogDescription>Le passage des candidats devant le jury</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {figee ? (
          <Alert variant="info">
            <Lock strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              Des notes sont posées{FINE}: la grille et les durées ne changent plus, pour que tous les candidats soient évalués de la même façon.
            </AlertDescription>
          </Alert>
        ) : null}
        <Field invalid={errors.grilleId ? true : undefined} className="gap-1.5" disabled={figee}>
          <FieldLabel>Grille d’évaluation</FieldLabel>
          <Controller
            control={form.control}
            name="grilleId"
            render={({ field }) => (
              <Select items={choix} value={field.value || null} onValueChange={(v) => field.onChange(typeof v === "string" ? v : "")} disabled={figee}>
                <SelectTrigger onBlur={field.onBlur}>
                  <SelectValue placeholder="Choisissez une grille…" />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {grilles.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="truncate">{g.archivee ? `${g.titre} (archivée)` : g.titre}</span>
                        <span className="texte-meta truncate text-ink-3">
                          {[g.certification, `${g.competences}${INSECABLE}compétence${g.competences > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError match>{errors.grilleId?.message}</FieldError>
        </Field>
        <Field invalid={errors.intitule ? true : undefined} className="gap-1.5">
          <FieldLabel>Intitulé (facultatif)</FieldLabel>
          <Input autoComplete="off" {...form.register("intitule")} />
          {intitule ? null : <FieldExemple>Soutenance du bloc 2</FieldExemple>}
          <FieldDescription>Vide, l’épreuve prend le titre de la grille</FieldDescription>
          <FieldError match>{errors.intitule?.message}</FieldError>
        </Field>
        <FieldSet className="grid gap-2">
          <FieldLegend className="text-sm font-medium text-ink">Modalité</FieldLegend>
          <Controller
            control={form.control}
            name="modalite"
            render={({ field }) => (
              <RadioGroup<(typeof MODALITES_EPREUVE)[number]>
                value={field.value}
                onValueChange={(v) => v && field.onChange(v)}
                className="flex flex-wrap gap-x-5 gap-y-1"
              >
                {MODALITES_EPREUVE.map((m) => (
                  <label key={m} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                    <Radio value={m} />
                    {LIBELLES_MODALITE_EPREUVE[m]}
                  </label>
                ))}
              </RadioGroup>
            )}
          />
        </FieldSet>
        {modalite === "PRESENTIEL" ? (
          <Field invalid={errors.lieu ? true : undefined} className="gap-1.5">
            <FieldLabel>Lieu</FieldLabel>
            <Input autoComplete="off" {...form.register("lieu")} />
            <FieldExemple>Salle 2, 12 rue de la Paix, Lyon</FieldExemple>
            <FieldError match>{errors.lieu?.message}</FieldError>
          </Field>
        ) : (
          <Field invalid={errors.lienVisio ? true : undefined} className="gap-1.5">
            <FieldLabel>Lien de la visio</FieldLabel>
            <Input type="url" inputMode="url" autoComplete="off" {...form.register("lienVisio")} />
            <FieldDescription>Envoyé dans la convocation et l’invitation des jurés</FieldDescription>
            <FieldError match>{errors.lienVisio?.message}</FieldError>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          {duree("dureePresentationMin", "Présentation (min)")}
          {duree("dureeQuestionsMin", "Questions (min)")}
        </div>
        {erreurServeur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreurServeur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          {id ? "Enregistrer" : "Créer l’épreuve"}
        </Button>
      </DialogFooter>
    </form>
  );
}
