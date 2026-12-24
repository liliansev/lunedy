"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { signerParLien } from "@/app/(public)/emargement/actions";
import { Etat } from "@/components/etat";
import { Signature } from "@/components/icones";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { echecAction } from "@/lib/action-echouee";
import { signerParLienSchema } from "@/lib/validations/qualiopi";

const HEURE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Signature depuis le lien d'un créneau. Une fois signé, « Signer pour une autre personne » rend un formulaire vide :
// l'appareil du formateur peut passer de main en main.
export function SignerParLien({ jeton }: { jeton: string }) {
  const [signeLe, setSigneLe] = useState<string | null>(null);
  if (signeLe)
    return (
      <div className="grid justify-items-start gap-4" role="status">
        <Etat ton="succes" detail={`à ${HEURE.format(new Date(signeLe))}`}>
          Votre présence est signée
        </Etat>
        <Button variant="outline" onClick={() => setSigneLe(null)}>
          Signer pour une autre personne
        </Button>
      </div>
    );
  return <Formulaire jeton={jeton} signe={setSigneLe} />;
}

function Formulaire({ jeton, signe }: { jeton: string; signe: (le: string) => void }) {
  const form = useForm<z.input<typeof signerParLienSchema>>({
    resolver: zodResolver(signerParLienSchema),
    defaultValues: { jeton, email: "", trace: "" },
  });
  const { isSubmitting, errors } = form.formState;

  async function envoyer(valeurs: z.input<typeof signerParLienSchema>) {
    const r = await signerParLien(valeurs).catch((e: unknown) => ({
      ok: false as const,
      champ: "trace" as const,
      erreur: echecAction("émargement par lien", e),
    }));
    if (r.ok) return signe(r.signeLe);
    form.setError(r.champ, { message: r.erreur }, { shouldFocus: true });
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-5">
      <Field invalid={errors.email ? true : undefined} className="gap-1.5">
        <FieldLabel>Votre adresse e-mail</FieldLabel>
        <Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} {...form.register("email")} />
        <FieldDescription>Celle de votre convocation</FieldDescription>
        <FieldError match>{errors.email?.message}</FieldError>
      </Field>
      <PaveSignature disabled={isSubmitting} onChange={(trace) => form.setValue("trace", trace ?? "", { shouldValidate: form.formState.isSubmitted })} />
      {errors.trace?.message ? (
        <p role="alert" className="texte-meta text-error">
          {errors.trace.message}
        </p>
      ) : null}
      <div className="grid justify-items-start gap-2 border-t border-line pt-4">
        <Button type="submit" variant="jaune" chargement={isSubmitting}>
          <Signature data-icon="inline-start" aria-hidden="true" />
          Signer
        </Button>
        <p className="texte-meta text-pretty text-ink-3">En signant, vous attestez votre présence</p>
      </div>
    </form>
  );
}
