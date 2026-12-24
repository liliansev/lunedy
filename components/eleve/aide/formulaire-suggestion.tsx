"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { proposerSujet } from "@/app/(eleve)/aide/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldExemple, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { echecAction } from "@/lib/action-echouee";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { SUGGESTION_MAX, type SuggestionEntree, suggestionSchema } from "@/lib/validations/reglages";

// « Proposer un sujet de vidéo » (page d'aide) : 10 à 1 000 caractères, compteur en mono sous le champ, toast de
// confirmation et champ vidé. Un refus du serveur (5 propositions par jour au plus) s'affiche sous le champ.
export function FormulaireSuggestion() {
  const form = useForm<SuggestionEntree>({ resolver: zodResolver(suggestionSchema), defaultValues: { texte: "" } });
  const { isSubmitting, errors } = form.formState;
  const texte = useWatch({ control: form.control, name: "texte" });
  const longueur = texte.trim().length;

  async function envoyer(valeurs: SuggestionEntree) {
    // Une action qui lève (onglet resté ouvert pendant un déploiement, coupure réseau) : un message clair, sans le texte
    // brut du navigateur, et l'erreur dans la console.
    const r = await proposerSujet(valeurs).catch((erreur: unknown) => ({ ok: false as const, erreur: echecAction("aide, proposition de sujet", erreur) }));
    if (!r.ok) {
      form.setError("texte", { message: r.erreur }, { shouldFocus: true });
      return;
    }
    form.reset({ texte: "" });
    toast.success(`Merci${FINE}! Votre proposition est arrivée.`);
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-3">
      <Field invalid={errors.texte ? true : undefined} className="gap-1.5">
        <FieldLabel>Votre sujet</FieldLabel>
        <Textarea rows={4} maxLength={SUGGESTION_MAX} className="min-h-28" {...form.register("texte")} />
        {/* Une ligne sous le champ (2026-11-13) : l'exemple dit déjà quoi proposer, le compteur à sa droite. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <FieldExemple>relancer par e-mail une facture impayée depuis 15 jours</FieldExemple>
          <span className={cn("donnee text-xs", longueur > SUGGESTION_MAX ? "text-error" : "text-ink-3")} aria-hidden="true">
            {formaterNombre(longueur)}
            {FINE}/{FINE}
            {formaterNombre(SUGGESTION_MAX)}
          </span>
        </div>
        <FieldError match>{errors.texte?.message}</FieldError>
      </Field>
      <Button type="submit" chargement={isSubmitting} className="justify-self-start">
        <Send data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Envoyer la proposition
      </Button>
    </form>
  );
}
