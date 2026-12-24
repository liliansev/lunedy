"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerContact } from "@/app/(admin)/admin/reglages/actions";
import { Button, Input } from "@/components/admin/controles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldExemple, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { useMarque } from "@/components/marque";
import { echecAction } from "@/lib/action-echouee";
import { FINE } from "@/lib/typographie";
import { type ContactEntree, contactSchema } from "@/lib/validations/reglages";

// Adresse de contact (montrée aux élèves : pied de la connexion, menu du compte, page d'aide, e-mails) et expéditeur
// des e-mails (liens de connexion, rappels, notifications). `domaine` : le domaine validé chez Resend (celui de
// EMAIL_FROM), null en développement ; `defaut` : l'expéditeur de EMAIL_FROM, utilisé tant qu'aucune adresse n'est saisie.
export function ContactExpediteur({ valeurs, domaine, defaut }: { valeurs: ContactEntree; domaine: string | null; defaut: string | null }) {
  // Exemples sous les champs : au nom de la marque
  const marque = useMarque();
  const exempleNom = `Équipe ${marque.nomCourt}`;
  const exempleLocal = "contact";
  const router = useRouter();
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const form = useForm<ContactEntree>({ resolver: zodResolver(contactSchema), defaultValues: valeurs });
  const { errors, isSubmitting, isDirty } = form.formState;

  async function envoyer(v: ContactEntree) {
    setErreurServeur(null);
    try {
      const r = await enregistrerContact(v);
      if (!r.ok) return setErreurServeur(r.erreur);
      form.reset(contactSchema.parse(v));
      toast.success(`Enregistré${FINE}: tout le site affiche déjà ces adresses.`);
      router.refresh();
    } catch (erreur) {
      setErreurServeur(echecAction("réglages, contact et expéditeur", erreur));
    }
  }

  const invalide = (nom: keyof ContactEntree) => (errors[nom] ? true : undefined);
  const erreur = (nom: keyof ContactEntree) => <FieldError match>{errors[nom]?.message}</FieldError>;

  return (
    <form onSubmit={form.handleSubmit(envoyer)} noValidate className="grid gap-5 px-4 py-4">
      <Field invalid={invalide("contact")} className="gap-1.5">
        <FieldLabel>Adresse de contact</FieldLabel>
        <Input type="email" autoComplete="off" spellCheck={false} className="max-w-md" {...form.register("contact")} />
        <FieldDescription>Sur la page d’aide, la connexion et dans les e-mails.</FieldDescription>
        {erreur("contact")}
      </Field>

      <FieldSet className="grid gap-3 border-t border-line pt-5">
        <FieldLegend className="titre-carte float-left mb-1 w-full">Expéditeur des e-mails</FieldLegend>
        <div className="grid gap-3 @min-[640px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Field invalid={invalide("expediteurNom")} className="gap-1.5">
            <FieldLabel>Nom affiché</FieldLabel>
            <Input autoComplete="off" maxLength={60} {...form.register("expediteurNom")} />
            <FieldExemple>{exempleNom}</FieldExemple>
            {erreur("expediteurNom")}
          </Field>
          <Field invalid={invalide("expediteurEmail")} className="gap-1.5">
            <FieldLabel>Adresse d’expédition</FieldLabel>
            <Input type="email" autoComplete="off" spellCheck={false} {...form.register("expediteurEmail")} />
            <FieldExemple>
              <span className="donnee">
                {domaine ? `${exempleLocal}@${domaine}` : "contact@votre-domaine.fr"}
              </span>
            </FieldExemple>
            {erreur("expediteurEmail")}
          </Field>
        </div>
        {/* Une ligne : le domaine imposé, puis l'adresse réelle utilisée à vide (jamais le nom de la variable, 2026-11-13) */}
        <FieldDescription>
          {domaine ? (
            <>
              Une adresse en <span className="donnee text-ink-2">@{domaine}</span>
              {FINE}; vide,{" "}
            </>
          ) : (
            "Vide, "
          )}
          {defaut ? (
            <>
              les e-mails partent de <span className="donnee text-ink-2">{defaut}</span>.
            </>
          ) : (
            "les e-mails partent de l’expéditeur par défaut du serveur."
          )}
        </FieldDescription>
        {domaine ? null : (
          <Alert variant="info">
            <Info strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              EMAIL_FROM n’est pas défini sur ce serveur (développement){FINE}: toute adresse est acceptée, et les e-mails s’écrivent dans le journal du serveur
              au lieu de partir. En production, seule une adresse du domaine validé chez Resend est acceptée.
            </AlertDescription>
          </Alert>
        )}
      </FieldSet>

      {erreurServeur ? <Alert variant="erreur">{erreurServeur}</Alert> : null}
      <div>
        <Button type="submit" chargement={isSubmitting} disabled={!isDirty}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
