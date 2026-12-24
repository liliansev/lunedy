"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { deposerReclamation } from "@/app/(eleve)/reclamation/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { echecAction } from "@/lib/action-echouee";
import { EMAIL } from "@/lib/typographie";

export type SessionEleve = { id: string; libelle: string };

const AUCUNE = "aucune";

// Mêmes contraintes que reclamationEleveSchema (lib/validations/qualiopi.ts), la session en chaîne pour la liste.
const schema = z.object({
  session: z.string(),
  objet: z.string().trim().min(1, "Donnez un objet.").max(200, "200 caractères au plus."),
  message: z.string().trim().min(10, "Décrivez la difficulté en quelques mots.").max(5000, "5000 caractères au plus."),
});
type Entree = z.infer<typeof schema>;

// Formulaire de réclamation du stagiaire : objet, description, session concernée (facultative, parmi ses inscriptions ;
// choisie d'office quand il n'y en a qu'une, « Aucune en particulier » reste au choix).
// Envoyée, la réclamation laisse place à une confirmation, et la liste de ses réclamations se met à jour.
export function FormulaireReclamation({ sessions }: { sessions: SessionEleve[] }) {
  const router = useRouter();
  const [envoyee, setEnvoyee] = useState(false);
  const parDefaut = sessions.length === 1 ? sessions[0].id : AUCUNE;
  const form = useForm<Entree>({ resolver: zodResolver(schema), defaultValues: { session: parDefaut, objet: "", message: "" } });
  const { errors, isSubmitting } = form.formState;
  const items = [{ value: AUCUNE, label: "Aucune en particulier" }, ...sessions.map((s) => ({ value: s.id, label: s.libelle }))];

  async function envoyer(v: Entree) {
    const r = await deposerReclamation({ sessionId: v.session === AUCUNE ? null : v.session, objet: v.objet, message: v.message }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("réclamation", e),
    }));
    if (!r.ok) {
      form.setError("root", { message: r.erreur });
      return;
    }
    form.reset();
    setEnvoyee(true);
    router.refresh();
  }

  if (envoyee) {
    return (
      // Le focus passe sur la confirmation à son arrivée (le formulaire et son bouton ont disparu)
      <div ref={(el) => el?.focus()} tabIndex={-1} className="grid gap-4 outline-none">
        <Alert variant="succes" role="status">
          <CircleCheck strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Votre réclamation est enregistrée</AlertTitle>
          <AlertDescription>L’équipe la lit et vous répond par {EMAIL}. Vous suivez son traitement ci-dessous.</AlertDescription>
        </Alert>
        <Button variant="outline" className="justify-self-start" onClick={() => setEnvoyee(false)}>
          Signaler autre chose
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid min-w-0 gap-4">
      {sessions.length ? (
        <Controller
          control={form.control}
          name="session"
          render={({ field }) => (
            <Field className="min-w-0 gap-1.5">
              <FieldLabel>
                Session concernée <span className="font-normal text-ink-3">(facultatif)</span>
              </FieldLabel>
              <Select items={items} value={field.value} onValueChange={(s) => s && field.onChange(s)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {items.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
      ) : null}
      <Field invalid={errors.objet ? true : undefined} className="gap-1.5">
        <FieldLabel>Objet</FieldLabel>
        <Input autoComplete="off" maxLength={200} {...form.register("objet")} />
        <FieldError match>{errors.objet?.message}</FieldError>
      </Field>
      <Field invalid={errors.message ? true : undefined} className="gap-1.5">
        <FieldLabel>Ce qui ne va pas</FieldLabel>
        <Textarea rows={5} maxLength={5000} className="min-h-32" {...form.register("message")} />
        <FieldDescription>Ce qui s’est passé, et ce que vous attendez</FieldDescription>
        <FieldError match>{errors.message?.message}</FieldError>
      </Field>
      {errors.root?.message ? <Alert variant="erreur">{errors.root.message}</Alert> : null}
      <Button type="submit" chargement={isSubmitting} className="justify-self-start">
        <Send data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Envoyer la réclamation
      </Button>
    </form>
  );
}
