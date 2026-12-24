"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Plus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { creerGrilleAction } from "@/app/(admin)/admin/grilles/actions";
import { Button, Input, Textarea } from "@/components/admin/controles";
import { BoutonEntete } from "@/components/admin/entete-page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { echecAction } from "@/lib/action-echouee";
import {
  analyserTableau,
  type EntreeNouvelleGrille,
  nouvelleGrilleSchema,
  type NouvelleGrilleValidee,
  resumeCompetences,
} from "@/lib/qualiopi/jury/import-tableau";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";
import { LIBELLES_TYPE_CERTIFICATION, TYPES_CERTIFICATION } from "@/lib/validations/jury";

const TYPES = TYPES_CERTIFICATION.map((t) => ({ value: t, label: LIBELLES_TYPE_CERTIFICATION[t] }));
// Messages montrés dans l'aperçu ; au-delà, « et N autres »
const MAX_MESSAGES = 5;

// « Nouvelle grille » (page /admin/grilles) : titre, certification et bloc visés, et, facultatif, le tableau des
// compétences et critères collé depuis un tableur. L'aperçu se met à jour à chaque frappe (« 9 compétences × 3 critères »,
// la liste des compétences, ce qui a été deviné et ce qui bloque) ; le serveur relit le même tableau à la création. Créée,
// la grille s'ouvre dans l'éditeur.
export function BoutonNouvelleGrille({ entete = true }: { entete?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const icone = <Plus strokeWidth={1.75} aria-hidden="true" />;
  return (
    <>
      {entete ? (
        <BoutonEntete icone={icone} onClick={() => setOuvert(true)}>
          Nouvelle grille
        </BoutonEntete>
      ) : (
        <Button onClick={() => setOuvert(true)}>
          {icone}
          Nouvelle grille
        </Button>
      )}
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent className="w-[min(640px,calc(100%-24px))]">{ouvert ? <Formulaire fermer={() => setOuvert(false)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

function Messages({ messages }: { messages: string[] }) {
  const autres = messages.length - MAX_MESSAGES;
  return (
    <ul className="grid gap-0.5">
      {messages.slice(0, MAX_MESSAGES).map((m) => (
        <li key={m}>{m}</li>
      ))}
      {autres > 0 ? (
        <li>
          et {formaterNombre(autres)}
          {INSECABLE}autre{autres > 1 ? "s" : ""}
        </li>
      ) : null}
    </ul>
  );
}

function Formulaire({ fermer }: { fermer: () => void }) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<EntreeNouvelleGrille, unknown, NouvelleGrilleValidee>({
    resolver: zodResolver(nouvelleGrilleSchema),
    defaultValues: { titre: "", certificationType: "RNCP", certificationCode: "", certificationIntitule: "", blocCode: "", blocIntitule: "", tableau: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "certificationType" });
  const tableau = useWatch({ control: form.control, name: "tableau" }) ?? "";
  // L'aperçu suit la frappe sans la ralentir (un tableau de 360 lignes s'analyse en quelques millisecondes)
  const differe = useDeferredValue(tableau);
  const analyse = useMemo(() => analyserTableau(differe), [differe]);
  const resume = analyse.competences.length ? resumeCompetences(analyse.competences.map((c) => c.criteres.length)) : null;

  async function envoyer(valeurs: NouvelleGrilleValidee) {
    setErreur(null);
    if (analyserTableau(valeurs.tableau ?? "").erreurs.length)
      return setErreur(`Le tableau collé a des erreurs${FINE}: corrigez-les dans le tableur, ou videz le champ.`);
    const r = await creerGrilleAction(valeurs).catch((e: unknown) => ({ ok: false as const, erreur: echecAction("grilles, création", e) }));
    if (!r.ok) return setErreur(r.erreur);
    fermer();
    const n = r.donnees.competences;
    toast.success("Grille créée.", {
      description: n
        ? `${formaterNombre(n)}${INSECABLE}compétence${n > 1 ? "s reprises" : " reprise"} du tableau`
        : "Écrivez ses compétences et leurs critères",
    });
    router.push(`/admin/grilles/${r.donnees.id}`);
  }

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>Nouvelle grille d’évaluation</DialogTitle>
        <DialogDescription>Pour noter une épreuve de certification</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field invalid={errors.titre ? true : undefined} className="gap-1.5">
          <FieldLabel>Titre de la grille</FieldLabel>
          <Input autoComplete="off" maxLength={200} {...form.register("titre")} />
          <FieldExemple>Épreuve du bloc 2, mise en situation</FieldExemple>
          <FieldError match>{errors.titre?.message}</FieldError>
        </Field>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <Controller
            control={form.control}
            name="certificationType"
            render={({ field }) => (
              <Field className="gap-1.5">
                <FieldLabel>Certification</FieldLabel>
                <Select items={TYPES} value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Field invalid={errors.certificationCode ? true : undefined} className="gap-1.5">
            <FieldLabel>{type === "AUTRE" ? "Code" : "Numéro"}</FieldLabel>
            <Input autoComplete="off" inputMode={type === "AUTRE" ? "text" : "numeric"} maxLength={20} {...form.register("certificationCode")} />
            {type === "AUTRE" ? <FieldDescription>Facultatif</FieldDescription> : <FieldExemple>41143</FieldExemple>}
            <FieldError match>{errors.certificationCode?.message}</FieldError>
          </Field>
        </div>
        <Field invalid={errors.certificationIntitule ? true : undefined} className="gap-1.5">
          <FieldLabel>Intitulé de la certification</FieldLabel>
          <Input autoComplete="off" maxLength={300} {...form.register("certificationIntitule")} />
          <FieldError match>{errors.certificationIntitule?.message}</FieldError>
        </Field>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)]">
          <Field invalid={errors.blocCode ? true : undefined} className="gap-1.5">
            <FieldLabel>Bloc</FieldLabel>
            <Input autoComplete="off" maxLength={20} {...form.register("blocCode")} />
            <FieldExemple>BC02</FieldExemple>
            <FieldError match>{errors.blocCode?.message}</FieldError>
          </Field>
          <Field invalid={errors.blocIntitule ? true : undefined} className="gap-1.5">
            <FieldLabel>Intitulé du bloc</FieldLabel>
            <Input autoComplete="off" maxLength={300} {...form.register("blocIntitule")} />
            <FieldError match>{errors.blocIntitule?.message}</FieldError>
          </Field>
        </div>

        <Field invalid={errors.tableau || analyse.erreurs.length ? true : undefined} className="gap-1.5">
          <FieldLabel>Compétences et critères</FieldLabel>
          <Textarea rows={5} spellCheck={false} className="max-h-60 font-mono text-sm" {...form.register("tableau")} />
          <FieldDescription>Facultatif. Collez depuis votre tableur trois colonnes, code, compétence et critère, une ligne par critère</FieldDescription>
          <FieldError match>{errors.tableau?.message}</FieldError>
        </Field>

        {resume ? (
          <section aria-labelledby="apercu-tableau" className="grid gap-2 rounded-md border border-line bg-surface-2 px-3 py-2.5">
            <h3 id="apercu-tableau" className="text-sm font-semibold text-ink" aria-live="polite">
              {resume}
            </h3>
            <ol className="grid max-h-44 gap-0.5 overflow-y-auto pr-1">
              {analyse.competences.map((c) => (
                <li key={c.code} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 text-sm">
                  <span className="donnee truncate text-xs text-ink-3">{c.code}</span>
                  <span className="truncate text-ink-2">{c.intitule || "Intitulé manquant"}</span>
                  <span className="texte-meta text-ink-3">
                    {formaterNombre(c.criteres.length)}
                    {INSECABLE}critère{c.criteres.length > 1 ? "s" : ""}
                  </span>
                </li>
              ))}
            </ol>
            {analyse.entete ? <p className="texte-meta text-ink-3">Première ligne lue comme en-tête, ignorée</p> : null}
          </section>
        ) : null}
        {analyse.avertissements.length ? (
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertTitle>À vérifier</AlertTitle>
            <AlertDescription>
              <Messages messages={analyse.avertissements} />
            </AlertDescription>
          </Alert>
        ) : null}
        {analyse.erreurs.length ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertTitle>Tableau à corriger</AlertTitle>
            <AlertDescription>
              <Messages messages={analyse.erreurs} />
            </AlertDescription>
          </Alert>
        ) : null}
        {erreur ? (
          <Alert variant="erreur">
            <CircleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>{erreur}</AlertDescription>
          </Alert>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit" chargement={isSubmitting}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Créer la grille
        </Button>
      </DialogFooter>
    </form>
  );
}
