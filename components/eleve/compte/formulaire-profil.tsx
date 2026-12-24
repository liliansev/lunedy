"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerProfil, passerProfil } from "@/app/(eleve)/compte/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type ProfilInput, type ProfilValide, profilSchema } from "@/lib/validations/compte";

export type Profil = { nom: string; societe: string | null; adresse: string | null };

const ECHEC = "Votre profil n’a pas été enregistré. Vérifiez votre connexion puis réessayez.";

// Profil de l'élève : le nom, l'entreprise et l'adresse postale, imprimés sur les attestations (onglet Attestations de
// Mon compte, qui ne fait que les lire). Un seul formulaire, deux places : « Mon compte » (`compte` : « Enregistrer »
// ne s'allume qu'une fois un champ changé) et la carte de l'accueil, après la première leçon terminée (`bienvenue` : «
// Enregistrer » et « Plus tard », qui la ferment toutes deux). Une ligne d'aide sous chaque champ, une seule ligne à
// 393 px.
export function FormulaireProfil({ profil, variante = "compte" }: { profil: Profil; variante?: "compte" | "bienvenue" }) {
  const router = useRouter();
  const [passe, setPasse] = useState(false);
  const form = useForm<ProfilInput, unknown, ProfilValide>({
    resolver: zodResolver(profilSchema),
    defaultValues: { nom: profil.nom, societe: profil.societe ?? "", adresse: profil.adresse ?? "" },
  });
  const { isSubmitting, isDirty, errors } = form.formState;

  // Le serveur revalide la saisie brute (champs vides compris) : on lui envoie ce qui a été tapé, pas la sortie du schéma
  async function enregistrer() {
    const r = await enregistrerProfil(form.getValues()).catch((erreur: unknown) => {
      console.error(erreur);
      return { ok: false as const, erreur: ECHEC };
    });
    if (!r.ok) {
      // Le nom est le seul champ que le serveur peut refuser pour une autre raison que sa longueur
      form.setError("nom", { message: r.erreur }, { shouldFocus: true });
      return;
    }
    form.reset({ nom: r.donnees.nom, societe: r.donnees.societe ?? "", adresse: r.donnees.adresse ?? "" });
    toast("Profil enregistré.");
    router.refresh();
  }

  async function plusTard() {
    setPasse(true);
    const r = await passerProfil().catch(() => ({ ok: false as const, erreur: "La carte n’a pas pu être fermée. Réessayez." }));
    if (!r.ok) {
      setPasse(false);
      toast.error(r.erreur);
      return;
    }
    router.refresh();
  }

  const bienvenue = variante === "bienvenue";
  return (
    <form noValidate onSubmit={form.handleSubmit(enregistrer)} className="grid gap-4">
      <Field invalid={errors.nom ? true : undefined} className="gap-1.5">
        <FieldLabel>Nom</FieldLabel>
        <Input data-icone="personne" autoComplete="name" maxLength={60} {...form.register("nom")} />
        {errors.nom ? <FieldError match>{errors.nom.message}</FieldError> : <FieldDescription>Sous vos questions et sur vos attestations</FieldDescription>}
      </Field>
      <div className="grid gap-4 @min-[560px]:grid-cols-2">
        <Field invalid={errors.societe ? true : undefined} className="gap-1.5">
          <FieldLabel>Entreprise (facultatif)</FieldLabel>
          <Input data-icone="entreprise" autoComplete="organization" maxLength={120} {...form.register("societe")} />
          {errors.societe ? <FieldError match>{errors.societe.message}</FieldError> : null}
        </Field>
        <Field invalid={errors.adresse ? true : undefined} className="gap-1.5">
          <FieldLabel>Adresse postale (facultatif)</FieldLabel>
          <Input data-icone="adresse" autoComplete="street-address" maxLength={200} {...form.register("adresse")} />
          {errors.adresse ? <FieldError match>{errors.adresse.message}</FieldError> : null}
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" chargement={isSubmitting} disabled={(!bienvenue && !isDirty) || passe}>
          Enregistrer
        </Button>
        {bienvenue ? (
          <Button type="button" variant="ghost" chargement={passe} disabled={isSubmitting} onClick={plusTard}>
            Plus tard
          </Button>
        ) : null}
      </div>
    </form>
  );
}
