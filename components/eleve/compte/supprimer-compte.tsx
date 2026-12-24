"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2, UserX } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { supprimerMonCompte } from "@/app/(eleve)/compte/actions";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ConsequencesSuppression } from "@/components/eleve/compte/consequences-suppression";
import { FINE } from "@/lib/typographie";
import { type SuppressionInput, suppressionSchema } from "@/lib/validations/compte";

// Suppression du compte (« Mon compte ») : l'élève recopie son adresse dans la fenêtre pour confirmer. Le bouton de la
// page est un contour à l'encre d'erreur ; seul celui de la fenêtre est en erreur pleine. Une fois le compte supprimé,
// rechargement complet vers la page d'au revoir (la session n'existe plus, Next ne doit rien garder en mémoire).
export function SupprimerCompte({ email }: { email: string }) {
  const [ouvert, setOuvert] = useState(false);
  const form = useForm<SuppressionInput>({ resolver: zodResolver(suppressionSchema), defaultValues: { confirmation: "" } });
  const { isSubmitting, errors } = form.formState;
  // « Supprimer définitivement » ne s'active qu'une fois l'adresse recopiée (casse et espaces autour ignorés, comme le
  // serveur) : un clic sur un champ vide ne doit pas pouvoir partir.
  const recopiee = useWatch({ control: form.control, name: "confirmation" }).trim().toLowerCase() === email.trim().toLowerCase();

  async function supprimer(valeurs: SuppressionInput) {
    const r = await supprimerMonCompte(valeurs).catch((erreur: unknown) => {
      console.error(erreur);
      return { ok: false as const, erreur: "La suppression n’a pas abouti. Vérifiez votre connexion puis réessayez." };
    });
    if (!r.ok) {
      form.setError("confirmation", { message: r.erreur }, { shouldFocus: true });
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- voulu : vider l'état client après la suppression
    window.location.assign(`/connexion/au-revoir${r.donnees.factures ? `?factures=${r.donnees.factures}` : ""}`);
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (isSubmitting) return details.cancel();
        setOuvert(o);
        if (!o) form.reset({ confirmation: "" });
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="outline" className="justify-self-start border-error/40 text-error hover:border-error/60 hover:text-error" />}
      >
        <Trash2 data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Supprimer mon compte
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form noValidate onSubmit={form.handleSubmit(supprimer)} className="contents">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UserX strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>Supprimer votre compte{FINE}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              <b>C’est définitif.</b>
            </AlertDialogDescription>
            <ConsequencesSuppression className="text-sm" />
            <Field invalid={errors.confirmation ? true : undefined} className="gap-1.5">
              <FieldLabel>
                {/* Une seule ligne de texte (le libellé est en flex) ; une adresse longue passe à la ligne au téléphone */}
                <span className="[overflow-wrap:anywhere]">
                  Recopiez <span className="font-semibold text-ink">{email}</span> pour confirmer
                </span>
              </FieldLabel>
              <Input type="email" autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} {...form.register("confirmation")} />
              <FieldError match>{errors.confirmation?.message}</FieldError>
            </Field>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose disabled={isSubmitting} render={<Button variant="ghost" />}>
              Annuler
            </AlertDialogClose>
            <Button type="submit" variant="destructive" chargement={isSubmitting} disabled={!recopiee}>
              Supprimer définitivement
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
