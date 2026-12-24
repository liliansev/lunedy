"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { signerConvention } from "@/app/(public)/convention/actions";
import { Signature } from "@/components/icones";
import { PaveSignature } from "@/components/qualiopi/pave-signature";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { echecAction } from "@/lib/action-echouee";
import { signerConventionSchema } from "@/lib/validations/qualiopi";

type Entree = z.input<typeof signerConventionSchema>;

export function LienDocument({ href, principal, ouvrir, children }: { href: string; principal?: boolean; ouvrir?: () => void; children: ReactNode }) {
  return (
    <Button variant={principal ? "jaune" : "outline"} render={<a href={href} target="_blank" rel="noopener" onClick={ouvrir} />}>
      <FileText data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
      {children}
      <span className="sr-only"> (nouvel onglet)</span>
    </Button>
  );
}

// Le document s'ouvre d'abord ; le formulaire de signature ne paraît qu'ensuite.
export function SignerConvention({
  jeton,
  document,
  contrat,
  nom,
  qualite,
  lu: dejaLu,
}: {
  jeton: string;
  document: string;
  contrat: boolean;
  nom: string;
  qualite: string;
  lu: boolean;
}) {
  const [lu, setLu] = useState(dejaLu);
  const objet = contrat ? "le contrat" : "la convention";
  return (
    <>
      <div className="grid justify-items-start gap-3">
        <LienDocument href={document} principal={!lu} ouvrir={() => setLu(true)}>
          {lu ? `Relire ${objet}` : `Lire ${objet}`}
        </LienDocument>
        {lu ? null : <p className="texte-meta text-ink-3">Vous pourrez signer après l’avoir ouvert</p>}
      </div>
      {lu ? <Formulaire jeton={jeton} contrat={contrat} nom={nom} qualite={qualite} /> : null}
    </>
  );
}

function Formulaire({ jeton, contrat, nom, qualite }: { jeton: string; contrat: boolean; nom: string; qualite: string }) {
  const router = useRouter();
  const [signe, setSigne] = useState(false);
  const form = useForm<Entree, unknown, z.output<typeof signerConventionSchema>>({
    resolver: zodResolver(signerConventionSchema),
    // La case part décochée : l'accord est un geste du signataire
    defaultValues: { jeton, nom, qualite, trace: "" },
  });
  const { isSubmitting, isSubmitted, errors } = form.formState;

  const envoyer = form.handleSubmit(async (valeurs) => {
    const r = await signerConvention({ ...valeurs, qualite: valeurs.qualite ?? "" }).catch((e: unknown) => ({
      ok: false as const,
      erreur: echecAction("signature de la convention", e),
    }));
    if (!r.ok) return form.setError("root", { message: r.erreur });
    setSigne(true);
    router.refresh();
  });

  return (
    <form noValidate onSubmit={envoyer} className="grid gap-5 border-t border-line pt-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
          <FieldLabel>Votre nom</FieldLabel>
          <Input autoComplete="name" {...form.register("nom")} />
          <FieldError match>{errors.nom?.message}</FieldError>
        </Field>
        {contrat ? null : (
          <Field invalid={errors.qualite ? true : undefined} className="gap-1.5">
            <FieldLabel>Votre fonction (facultatif)</FieldLabel>
            <Input autoComplete="organization-title" {...form.register("qualite")} />
            <FieldError match>{errors.qualite?.message}</FieldError>
          </Field>
        )}
      </div>
      <PaveSignature disabled={isSubmitting || signe} onChange={(trace) => form.setValue("trace", trace ?? "", { shouldValidate: isSubmitted })} />
      {errors.trace?.message ? (
        <p role="alert" className="texte-meta text-error">
          {errors.trace.message}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        <Controller
          control={form.control}
          name="accord"
          render={({ field }) => (
            <label className="flex cursor-pointer items-start gap-3 text-pretty">
              <Checkbox
                ref={field.ref}
                className="mt-0.5"
                checked={field.value === true}
                aria-invalid={errors.accord ? true : undefined}
                onCheckedChange={(v) => form.setValue("accord", (v === true) as true, { shouldValidate: isSubmitted })}
              />
              <span>
                J’ai lu {contrat ? "le contrat, j’en accepte les termes" : "la convention, j’en accepte les termes"} et je signe par voie électronique
              </span>
            </label>
          )}
        />
        {errors.accord?.message ? (
          <p role="alert" className="texte-meta text-error">
            {errors.accord.message}
          </p>
        ) : null}
      </div>
      {errors.root?.message ? (
        <p role="alert" className="texte-meta text-error">
          {errors.root.message}
        </p>
      ) : null}
      <Button type="submit" variant="jaune" className="justify-self-start" chargement={isSubmitting || signe}>
        <Signature data-icon="inline-start" aria-hidden="true" />
        Signer {contrat ? "le contrat" : "la convention"}
      </Button>
    </form>
  );
}
