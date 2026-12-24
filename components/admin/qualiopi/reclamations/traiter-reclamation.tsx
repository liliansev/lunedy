"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { z } from "zod";
import { repondreReclamation } from "@/app/(admin)/admin/reclamations/actions";
import { Button, Textarea } from "@/components/admin/controles";
import { LIBELLES_STATUT_RECLAMATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { ControleSegmente } from "@/components/controle-segmente";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL, FINE } from "@/lib/typographie";
import { STATUTS_RECLAMATION } from "@/lib/validations/qualiopi";

const schema = z.object({
  statut: z.enum(STATUTS_RECLAMATION),
  reponse: z.string().trim().max(5000, "5000 caractères au plus."),
  envoyer: z.boolean(),
});
type Entree = z.infer<typeof schema>;

// Traitement d'une réclamation : statut (ouverte, en cours, traitée), réponse, et « Envoyer la réponse par e-mail » au
// stagiaire quand on connaît son adresse. Passer « Traitée » date le traitement (lib/qualiopi/reclamations.ts).
export function TraiterReclamation({
  id,
  statut,
  reponse,
  adresse,
}: {
  id: string;
  statut: (typeof STATUTS_RECLAMATION)[number];
  reponse: string | null;
  // Adresse du stagiaire ou du tiers ; sans elle, pas d'envoi possible
  adresse: string | null;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const form = useForm<Entree>({ resolver: zodResolver(schema), defaultValues: { statut, reponse: reponse ?? "", envoyer: false } });
  const { errors, isSubmitting, isDirty } = form.formState;
  const envoyer = useWatch({ control: form.control, name: "envoyer" });

  async function enregistrer(v: Entree) {
    setErreur(null);
    if (v.envoyer && !v.reponse) {
      form.setError("reponse", { message: "Écrivez la réponse avant de l’envoyer." }, { shouldFocus: true });
      return;
    }
    const r = await repondreReclamation({ id, statut: v.statut, reponse: v.reponse, envoyer: v.envoyer }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("réclamations, traitement", e),
    }));
    if (!r.ok) return setErreur(r.erreur);
    form.reset({ ...v, envoyer: false });
    const libelle = `Réclamation enregistrée, ${LIBELLES_STATUT_RECLAMATION[r.donnees.statut].toLowerCase()}.`;
    if (r.donnees.envoi === "envoye") toast.success(libelle, { description: `Réponse envoyée par ${EMAIL} à ${adresse}.` });
    else if (r.donnees.envoi === "echec") toast.warning(libelle, { description: `La réponse n’est pas partie${FINE}: réessayez dans un instant.` });
    else if (r.donnees.envoi === "sans_adresse")
      toast.warning(libelle, { description: `Aucune adresse ${EMAIL} valable${FINE}: la réponse n’est pas partie.` });
    else toast.success(libelle);
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(enregistrer)} noValidate className="grid gap-4">
      <Controller
        control={form.control}
        name="statut"
        render={({ field }) => (
          <FieldSet className="grid justify-items-start gap-1.5">
            <FieldLegend variant="label">Statut</FieldLegend>
            <ControleSegmente
              etiquette="Statut de la réclamation"
              repli="aucun"
              className="w-fit"
              valeur={field.value}
              onChange={(v) => field.onChange(v)}
              elements={STATUTS_RECLAMATION.map((s) => ({ valeur: s, libelle: LIBELLES_STATUT_RECLAMATION[s] }))}
            />
          </FieldSet>
        )}
      />
      <Field invalid={errors.reponse ? true : undefined} className="gap-1.5">
        <FieldLabel>Réponse</FieldLabel>
        <Textarea rows={5} maxLength={5000} className="min-h-32" {...form.register("reponse")} />
        <FieldDescription>Ce que vous répondez et la suite donnée</FieldDescription>
        <FieldError match>{errors.reponse?.message}</FieldError>
      </Field>
      {adresse ? (
        <Controller
          control={form.control}
          name="envoyer"
          render={({ field }) => (
            <Field orientation="horizontal" className="items-start gap-2.5">
              <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} className="mt-0.5" />
              <div className="grid gap-0.5">
                <FieldLabel>Envoyer la réponse par {EMAIL}</FieldLabel>
                <FieldDescription className="[overflow-wrap:anywhere]">À {adresse}</FieldDescription>
              </div>
            </Field>
          )}
        />
      ) : (
        <p className="texte-meta text-ink-3">
          Pas d’adresse {EMAIL} connue{FINE}: la réponse reste dans le registre.
        </p>
      )}
      {erreur ? <Alert variant="erreur">{erreur}</Alert> : null}
      <Button type="submit" chargement={isSubmitting} disabled={!isDirty && !envoyer} className="justify-self-start">
        <Save strokeWidth={1.75} aria-hidden="true" />
        {envoyer ? "Enregistrer et envoyer" : "Enregistrer"}
      </Button>
    </form>
  );
}
