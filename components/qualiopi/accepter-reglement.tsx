"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@ui-sdk/react/toast";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { accepterReglement } from "@/app/(eleve)/parcours/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { echecAction } from "@/lib/action-echouee";

// Case « J'ai lu le livret d'accueil et j'accepte le règlement intérieur » (indicateur 9) et son bouton. L'acceptation
// est datée et journalisée par l'action ; la page se relit ensuite (l'étape passe à « Accepté le … »).
const schema = z.object({ accepte: z.boolean().refine((v) => v, "Cochez la case pour confirmer votre lecture.") });

export function AccepterReglement({ inscriptionId, libelle }: { inscriptionId: string; libelle: string }) {
  const router = useRouter();
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { accepte: false } });
  const { isSubmitting, errors } = form.formState;

  async function envoyer() {
    const r = await accepterReglement({ inscriptionId }).catch((erreur: unknown) => ({
      ok: false as const,
      erreur: echecAction("parcours, règlement", erreur),
    }));
    if (!r.ok) {
      form.setError("accepte", { message: r.erreur });
      return;
    }
    toast.success("C’est noté, merci.");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(envoyer)} className="grid gap-4">
      <Controller
        control={form.control}
        name="accepte"
        render={({ field }) => (
          <Field orientation="horizontal" invalid={errors.accepte ? true : undefined} className="flex-wrap items-start gap-x-3 gap-y-1">
            <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />
            <FieldLabel className="flex-1 font-medium">{libelle}</FieldLabel>
            <FieldError match className="basis-full">
              {errors.accepte?.message}
            </FieldError>
          </Field>
        )}
      />
      <Button type="submit" chargement={isSubmitting} className="justify-self-start">
        Confirmer ma lecture
      </Button>
    </form>
  );
}
